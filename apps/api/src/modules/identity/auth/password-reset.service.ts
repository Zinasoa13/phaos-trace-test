import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { DataSource, IsNull, MoreThan, Repository } from 'typeorm';
import { AuditAction, RoleName } from '../../../common/enums';
import { PasswordHasherService } from '../../../infrastructure/security/password-hasher.service';
import { AuditService } from '../../audit/audit.service';
import { MailService } from '../../mail/mail.service';
import { SessionsService } from '../sessions/sessions.service';
import { User } from '../users/entities/user.entity';
import { PasswordResetToken } from './entities/password-reset-token.entity';

/** Rôles autorisés à réinitialiser leur mot de passe en autonomie. */
const ROLES_ELIGIBLES: readonly RoleName[] = [RoleName.RESPONSABLE_ENTREPRISE, RoleName.MINISTERE];

const DUREE_VALIDITE_MS = 30 * 60 * 1000;
const DUREE_VALIDITE_LIBELLE = '30 minutes';

/** Limites anti-abus (fenêtre glissante de 15 minutes). */
const FENETRE_LIMITE_MS = 15 * 60 * 1000;
const MAX_DEMANDES_PAR_EMAIL = 3;
const MAX_DEMANDES_PAR_IP = 10;

/** Réponse identique que le compte existe ou non (pas d'énumération des comptes). */
export const MESSAGE_DEMANDE_ENVOYEE =
  'Si un compte Responsable entreprise ou Ministère correspond à cette adresse, un e-mail de modification du mot de passe vient de lui être envoyé. Pensez à vérifier vos courriers indésirables.';

const LIEN_INVALIDE = 'Ce lien de modification est invalide ou a expiré. Faites une nouvelle demande depuis la page de connexion.';

const empreinte = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');

const masquerEmail = (email: string) => {
  const [local, domaine] = email.split('@');
  if (!domaine) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'•'.repeat(Math.max(1, local.length - visible.length))}@${domaine}`;
};

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private readonly demandes = new Map<string, number[]>();

  constructor(
    @InjectRepository(PasswordResetToken)
    private readonly tokensRepository: Repository<PasswordResetToken>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly passwordHasher: PasswordHasherService,
    private readonly sessionsService: SessionsService,
    private readonly auditService: AuditService,
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
  ) {}

  /** Compte une demande ; retourne `false` si la limite de la fenêtre est atteinte. */
  private enregistrerDemande(cle: string, maximum: number): boolean {
    const maintenant = Date.now();
    const recentes = (this.demandes.get(cle) ?? []).filter((t) => maintenant - t < FENETRE_LIMITE_MS);
    if (recentes.length >= maximum) {
      this.demandes.set(cle, recentes);
      return false;
    }
    recentes.push(maintenant);
    this.demandes.set(cle, recentes);
    return true;
  }

  private urlFrontend(): string {
    const brute = this.configService.get<string>('FRONTEND_URL', 'http://localhost:5173');
    return brute.split(',')[0].trim().replace(/\/+$/, '');
  }

  private nomAffiche(user: User): string {
    return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.username || user.email;
  }

  /**
   * Étape 1 — demande de réinitialisation. Répond toujours le même message ;
   * l'e-mail n'est envoyé que pour un compte entreprise/ministère actif.
   */
  async demanderReinitialisation(email: string, ipAddress?: string): Promise<{ message: string }> {
    if (ipAddress && !this.enregistrerDemande(`ip:${ipAddress}`, MAX_DEMANDES_PAR_IP)) {
      throw new HttpException(
        'Trop de demandes depuis cet appareil. Réessayez dans quelques minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const emailNormalise = email.trim().toLowerCase();
    if (!this.enregistrerDemande(`email:${emailNormalise}`, MAX_DEMANDES_PAR_EMAIL)) {
      // Limite par adresse atteinte : même réponse, aucun nouvel e-mail.
      return { message: MESSAGE_DEMANDE_ENVOYEE };
    }

    const user = await this.usersRepository
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.role', 'r')
      .where('LOWER(u.email) = :email', { email: emailNormalise })
      .getOne();

    const eligible =
      user &&
      user.isActive &&
      !user.isSuspended &&
      user.role &&
      ROLES_ELIGIBLES.includes(user.role.name);

    if (!eligible) {
      this.logger.log(`Demande de réinitialisation ignorée (compte inexistant ou non éligible).`);
      return { message: MESSAGE_DEMANDE_ENVOYEE };
    }

    const token = randomBytes(32).toString('base64url');
    const maintenant = new Date();
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(PasswordResetToken);
      // Une seule demande valide à la fois : les liens précédents deviennent caducs.
      await repo.update({ userId: user.id, usedAt: IsNull() }, { usedAt: maintenant });
      await repo.save(
        repo.create({
          userId: user.id,
          tokenHash: empreinte(token),
          expiresAt: new Date(maintenant.getTime() + DUREE_VALIDITE_MS),
          usedAt: null,
          ipAddress: ipAddress?.slice(0, 64) ?? null,
        }),
      );
    });

    await this.auditService.log({
      userId: user.id,
      action: AuditAction.PASSWORD_CHANGE,
      entity: 'User',
      entityId: user.id,
      organizationId: user.organizationId,
      ipAddress,
      details: { etape: 'demande_reinitialisation' },
    });

    // Envoi sans attendre : le temps de réponse ne révèle pas l'existence du compte.
    const resetUrl = `${this.urlFrontend()}/reinitialiser-mot-de-passe?token=${encodeURIComponent(token)}`;
    void this.mailService
      .sendPasswordReset({
        name: this.nomAffiche(user),
        email: user.email,
        resetUrl,
        expiresIn: DUREE_VALIDITE_LIBELLE,
      })
      .catch((erreur: unknown) => {
        this.logger.error(
          `Envoi de l'e-mail de réinitialisation impossible pour l'utilisateur ${user.id} : ${erreur instanceof Error ? erreur.message : String(erreur)}`,
        );
      });

    return { message: MESSAGE_DEMANDE_ENVOYEE };
  }

  private async trouverJetonValide(token: string): Promise<PasswordResetToken> {
    if (!token || token.length > 128) throw new BadRequestException(LIEN_INVALIDE);
    const jeton = await this.tokensRepository.findOne({
      where: { tokenHash: empreinte(token), usedAt: IsNull(), expiresAt: MoreThan(new Date()) },
      relations: { user: { role: true } },
    });
    const user = jeton?.user;
    if (
      !jeton ||
      !user ||
      !user.isActive ||
      user.isSuspended ||
      !user.role ||
      !ROLES_ELIGIBLES.includes(user.role.name)
    ) {
      throw new BadRequestException(LIEN_INVALIDE);
    }
    return jeton;
  }

  /** Étape 2 — vérifie le lien avant d'afficher le formulaire. */
  async verifierJeton(token: string): Promise<{ email: string; expire_le: Date }> {
    const jeton = await this.trouverJetonValide(token);
    return { email: masquerEmail(jeton.user!.email), expire_le: jeton.expiresAt };
  }

  /**
   * Étape 3 — enregistre le nouveau mot de passe, consomme le jeton et ferme
   * toutes les sessions du compte (reconnexion obligatoire).
   */
  async reinitialiser(
    token: string,
    nouveauMotDePasse: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ message: string }> {
    const jeton = await this.trouverJetonValide(token);
    const user = jeton.user!;

    if (await this.passwordHasher.compare(user.passwordHash, nouveauMotDePasse)) {
      throw new BadRequestException(
        'Le nouveau mot de passe doit être différent de l’ancien.',
      );
    }

    const hash = await this.passwordHasher.hash(nouveauMotDePasse);
    const maintenant = new Date();

    await this.dataSource.transaction(async (manager) => {
      // Consommation atomique : un double clic ou un rejeu ne passe qu'une fois.
      const consomme = await manager
        .getRepository(PasswordResetToken)
        .createQueryBuilder()
        .update()
        .set({ usedAt: maintenant })
        .where('id = :id AND used_at IS NULL', { id: jeton.id })
        .execute();
      if (!consomme.affected) throw new BadRequestException(LIEN_INVALIDE);

      await manager.getRepository(User).update(user.id, {
        passwordHash: hash,
        doitChangerMotDePasse: false,
      });
      await manager
        .getRepository(PasswordResetToken)
        .update({ userId: user.id, usedAt: IsNull() }, { usedAt: maintenant });
    });

    await this.sessionsService.revokeAllUserSessions(user.id);

    await this.auditService.log({
      userId: user.id,
      action: AuditAction.PASSWORD_CHANGE,
      entity: 'User',
      entityId: user.id,
      organizationId: user.organizationId,
      ipAddress,
      userAgent,
      details: { etape: 'reinitialisation_effectuee', sessions_revoquees: true },
    });

    void this.mailService
      .sendPasswordChanged({ name: this.nomAffiche(user), email: user.email, date: maintenant })
      .catch((erreur: unknown) => {
        this.logger.warn(
          `E-mail de confirmation non envoyé pour l'utilisateur ${user.id} : ${erreur instanceof Error ? erreur.message : String(erreur)}`,
        );
      });

    return {
      message: 'Votre mot de passe a été modifié. Toutes vos sessions ont été fermées : reconnectez-vous avec votre nouveau mot de passe.',
    };
  }
}
