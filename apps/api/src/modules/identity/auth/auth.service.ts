import { Injectable, UnauthorizedException, BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { RolesService } from '../roles/roles.service';
import { PasswordHasherService } from '../../../infrastructure/security/password-hasher.service';
import { TokenService } from './token.service';
import { SessionsService } from '../sessions/sessions.service';
import { AuditService } from '../../audit/audit.service';
import { LoginDto } from './dto/login.dto';
import { LoginPinDto } from './dto/login-pin.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { AuditAction, RoleName } from '../../../common/enums';
import { User } from '../users/entities/user.entity';
import { ChannelService } from '../../../common/services/channel.service';
import { UserChannel } from '../../../common/enums/user-channel.enum';
import { randomUUID } from 'crypto';

@Injectable()
export class AuthService {
  private readonly pinAttempts = new Map<string, { count: number; resetAt: number }>();
  private readonly MAX_PIN_ATTEMPTS = 5;
  private readonly PIN_WINDOW_MS = 15 * 60 * 1000;

  constructor(
    private readonly usersService: UsersService,
    private readonly rolesService: RolesService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly tokenService: TokenService,
    private readonly sessionsService: SessionsService,
    private readonly auditService: AuditService,
    private readonly channelService: ChannelService,
  ) {}

  /**
   * Connexion principale supportant email ou nom d'utilisateur, validation du mot de passe haché,
   * contrôle d'état actif/suspendu, matrice de canaux d'accès et génération des tokens JWT.
   */
  async login(dto: LoginDto, channel: UserChannel = UserChannel.WEB, ipAddress?: string, userAgent?: string) {
    const identifier = dto.email || dto.nom_utilisateur;
    const password = dto.mot_de_passe;

    if (!identifier || !password) {
      throw new UnauthorizedException('Identifiants incorrects.');
    }

    let user: User | null = null;
    if (dto.email) {
      user = await this.usersService.findByEmail(dto.email);
    }
    if (!user && dto.nom_utilisateur) {
      user = await this.usersService.findByUsername(dto.nom_utilisateur);
    }
    if (!user && identifier) {
      user = (await this.usersService.findByUsername(identifier)) || (await this.usersService.findByEmail(identifier));
    }

    if (!user) {
      await this.auditService.log({
        action: AuditAction.LOGIN_FAILED,
        entity: 'User',
        ipAddress,
        userAgent,
        details: { identifier, reason: 'Utilisateur inconnu' },
      });
      throw new UnauthorizedException('Identifiants incorrects.');
    }

    // Validation du canal selon la matrice de rôles (si canal spécifié)
    if (channel) {
      this.channelService.ensureUserChannel(user, channel);
    }

    const isMatch = await this.passwordHasher.compare(user.passwordHash, password);
    if (!isMatch) {
      await this.auditService.log({
        userId: user.id,
        action: AuditAction.LOGIN_FAILED,
        entity: 'User',
        entityId: user.id,
        organizationId: user.organizationId,
        ipAddress,
        userAgent,
        details: { identifier, reason: 'Mot de passe erroné' },
      });
      throw new UnauthorizedException('Identifiants incorrects.');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Ce compte utilisateur a été désactivé.');
    }

    if (user.isSuspended) {
      throw new UnauthorizedException('Ce compte utilisateur a été suspendu.');
    }

    const permissions = await this.rolesService.getRolePermissions(user.roleId);

    const { token: refreshToken, expiresAt } = await this.tokenService.generateRefreshToken(user.id);
    const sessionId = randomUUID();
    const accessToken = await this.tokenService.generateAccessToken(user, permissions, sessionId);
    const session = await this.sessionsService.createSession(
      user.id,
      refreshToken,
      expiresAt,
      ipAddress,
      userAgent,
      sessionId,
    );

    await this.usersService.updateLastLogin(user.id);

    await this.auditService.log({
      userId: user.id,
      action: AuditAction.LOGIN_SUCCESS,
      entity: 'User',
      entityId: user.id,
      organizationId: user.organizationId,
      ipAddress,
      userAgent,
      details: { sessionId: session.id },
    });

    const sanitizedUser = this.sanitizeUser(user, permissions);

    return {
      accessToken,
      access_token: accessToken,
      refreshToken,
      refresh_token: refreshToken,
      refreshExpiresAt: session.expiresAt,
      user: sanitizedUser,
      profil: sanitizedUser,
    };
  }

  /**
   * Méthode de commodité connexion(email, mot_de_passe) pour respecter scrupuleusement la spécification tâche 1.5.
   */
  async connexion(email: string, mot_de_passe: string, ipAddress?: string, userAgent?: string) {
    const dto: LoginDto = {
      email,
      mot_de_passe,
    };
    return this.login(dto, UserChannel.WEB, ipAddress, userAgent);
  }

  private assertPinRateLimit(key: string): void {
    const now = Date.now();
    const record = this.pinAttempts.get(key);
    if (!record) return;
    if (now > record.resetAt) {
      this.pinAttempts.delete(key);
      return;
    }
    if (record.count >= this.MAX_PIN_ATTEMPTS) {
      throw new HttpException(
        'Trop de tentatives de connexion PIN. Veuillez réessayer dans 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private recordPinFailure(key: string): void {
    const now = Date.now();
    const record = this.pinAttempts.get(key);
    if (!record || now > record.resetAt) {
      this.pinAttempts.set(key, { count: 1, resetAt: now + this.PIN_WINDOW_MS });
      return;
    }
    record.count += 1;
    this.pinAttempts.set(key, record);
  }

  /**
   * Authentification mobile par numéro de téléphone + code PIN (hashé)
   * réservée aux rôles AGENT_TERRAIN et REVENDEUR.
   */
  async loginByPin(
    dto: LoginPinDto,
    channel: UserChannel = UserChannel.MOBILE,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const telephone = (dto.telephone || dto.phoneNumber || '').trim();
    const codePin = (dto.code_pin || '').trim();

    if (!telephone || !codePin) {
      throw new UnauthorizedException('Numéro de téléphone et code PIN obligatoires.');
    }

    const rateKey = `${telephone}:${ipAddress || 'unknown'}`;
    this.assertPinRateLimit(rateKey);

    const user = await this.usersService.findByTelephone(telephone);
    if (!user || !user.code_pin_hash) {
      this.recordPinFailure(rateKey);
      await this.auditService.log({
        action: AuditAction.LOGIN_FAILED,
        entity: 'User',
        ipAddress,
        userAgent,
        details: { telephone, reason: 'Compte ou PIN introuvable' },
      });
      throw new UnauthorizedException('Identifiants PIN incorrects.');
    }

    const roleName = String(user.role?.name || '').toUpperCase();
    const estRoleMobilePin =
      roleName === RoleName.AGENT_TERRAIN ||
      roleName === RoleName.REVENDEUR ||
      roleName === RoleName.RESPONSABLE_PRODUIT;

    if (!estRoleMobilePin) {
      throw new UnauthorizedException(
        "L'authentification par code PIN est réservée aux Agents terrain et Revendeurs.",
      );
    }

    this.channelService.ensureUserChannel(user, channel);

    const isMatch = await this.passwordHasher.compare(user.code_pin_hash, codePin);
    if (!isMatch) {
      this.recordPinFailure(rateKey);
      await this.auditService.log({
        userId: user.id,
        action: AuditAction.LOGIN_FAILED,
        entity: 'User',
        entityId: user.id,
        organizationId: user.organizationId,
        ipAddress,
        userAgent,
        details: { telephone, reason: 'Code PIN erroné' },
      });
      throw new UnauthorizedException('Identifiants PIN incorrects.');
    }

    this.pinAttempts.delete(rateKey);

    if (!user.isActive) {
      throw new UnauthorizedException('Ce compte utilisateur a été désactivé.');
    }
    if (user.isSuspended) {
      throw new UnauthorizedException('Ce compte utilisateur a été suspendu.');
    }

    const permissions = await this.rolesService.getRolePermissions(user.roleId);
    const { token: refreshToken, expiresAt } = await this.tokenService.generateRefreshToken(user.id);
    const sessionId = randomUUID();
    const accessToken = await this.tokenService.generateAccessToken(user, permissions, sessionId);
    const session = await this.sessionsService.createSession(
      user.id,
      refreshToken,
      expiresAt,
      ipAddress,
      userAgent,
      sessionId,
    );

    await this.usersService.updateLastLogin(user.id);

    await this.auditService.log({
      userId: user.id,
      action: AuditAction.LOGIN_SUCCESS,
      entity: 'User',
      entityId: user.id,
      organizationId: user.organizationId,
      ipAddress,
      userAgent,
      details: { sessionId: session.id, authMode: 'PIN' },
    });

    const sanitizedUser = this.sanitizeUser(user, permissions);
    return {
      accessToken,
      access_token: accessToken,
      refreshToken,
      refresh_token: refreshToken,
      refreshExpiresAt: session.expiresAt,
      user: sanitizedUser,
      profil: sanitizedUser,
    };
  }

  async refresh(
    refreshToken: string,
    ipAddress?: string,
    userAgent?: string,
    channel: UserChannel = UserChannel.WEB,
  ) {
    const payload = await this.tokenService.verifyRefreshToken(refreshToken);
    const user = await this.usersService.findById(payload.sub);
    if (!user.isActive || user.isSuspended) {
      await this.sessionsService.revokeAllUserSessions(user.id);
      throw new UnauthorizedException('Ce compte n’est plus autorisé à renouveler sa session.');
    }
    this.channelService.ensureUserChannel(user, channel);
    const permissions = await this.rolesService.getRolePermissions(user.roleId);
    const { token: newRefreshToken, expiresAt } = await this.tokenService.generateRefreshToken(user.id);
    const newSessionId = randomUUID();
    const newAccessToken = await this.tokenService.generateAccessToken(user, permissions, newSessionId);
    await this.sessionsService.rotateSession(
      user.id, refreshToken, newRefreshToken, expiresAt, ipAddress, userAgent, newSessionId,
    );
    const sanitizedUser = this.sanitizeUser(user, permissions);
    return {
      accessToken: newAccessToken,
      access_token: newAccessToken,
      refreshToken: newRefreshToken,
      refresh_token: newRefreshToken,
      refreshExpiresAt: expiresAt,
      user: sanitizedUser,
    };
  }

  async logout(
    refreshToken: string | undefined,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
    accessSessionId?: string,
  ) {
    if (accessSessionId) {
      await this.sessionsService.revokeSession(accessSessionId, userId);
    } else if (refreshToken) {
      const session = await this.sessionsService.validateSession(userId, refreshToken);
      await this.sessionsService.revokeSession(session.id, userId);
    }
    await this.auditService.log({
      userId,
      action: AuditAction.LOGOUT,
      entity: 'User',
      entityId: userId,
      ipAddress,
      userAgent,
    });
    return { message: 'Déconnexion effectuée avec succès.' };
  }

  async changePassword(userId: string, dto: ChangePasswordDto, ipAddress?: string, userAgent?: string) {
    const user = await this.usersService.findById(userId);
    const isMatch = await this.passwordHasher.compare(user.passwordHash, dto.oldPassword);
    if (!isMatch) {
      throw new BadRequestException('Le mot de passe actuel est incorrect.');
    }
    const newPasswordHash = await this.passwordHasher.hash(dto.newPassword);
    await this.usersService.updatePassword(userId, newPasswordHash);
    await this.sessionsService.revokeAllUserSessions(userId);
    await this.auditService.log({
      userId,
      action: AuditAction.PASSWORD_CHANGE,
      entity: 'User',
      entityId: userId,
      organizationId: user.organizationId,
      ipAddress,
      userAgent,
    });
    return { message: 'Mot de passe modifié avec succès. Veuillez vous reconnecter.' };
  }

  async getMe(userId: string) {
    const user = await this.usersService.findById(userId);
    const permissions = await this.rolesService.getRolePermissions(user.roleId);
    return this.sanitizeUser(user, permissions);
  }

  private sanitizeUser(user: User, permissions: string[]) {
    return {
      id: user.id,
      nom_utilisateur: user.username,
      email: user.email,
      prenom: user.firstName,
      nom: user.lastName,
      telephone: user.telephone ?? user.phoneNumber,
      adresse: user.address ?? null,
      sous_role: user.subRole,
      dolibarr_tiers_id: user.dolibarrTiersId,
      est_actif: user.isActive,
      est_suspendu: user.isSuspended,
      doit_changer_mot_de_passe: user.doitChangerMotDePasse,
      type_agent: user.agentType,
      id_role: user.roleId,
      id_organisation: user.organizationId ?? null,
      date_creation: user.createdAt,
      date_mise_a_jour: user.updatedAt,
      role: {
        id: user.role.id,
        nom: user.role.name,
        libelle: user.role.label,
      },
      organisation: user.organization
        ? {
            id: user.organization.id,
            nom: user.organization.name,
            code: user.organization.code,
            type: user.organization.type,
          }
        : null,
      // Rattachement des comptes institutionnels.
      projet_ids: user.projet_ids,
      regions: user.regions,
      permissions,
      derniere_connexion: user.lastLoginAt,
    };
  }
}
