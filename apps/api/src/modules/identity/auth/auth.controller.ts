import { Controller, Post, Get, Body, Query, Req, Res, UseGuards, HttpCode, HttpStatus, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { Request, Response, CookieOptions } from 'express';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { LoginPinDto } from './dto/login-pin.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto';
import { PasswordResetService } from './password-reset.service';
import { CreateUserByAdminDto } from '../users/dto/create-user-by-admin.dto';
import { CreateEnterpriseWithManagerDto } from './dto/create-enterprise-with-manager.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { serialiserUtilisateur } from '../users/serializers/utilisateur.serializer';
import { ChannelService } from '../../../common/services/channel.service';
import { UserChannel } from '../../../common/enums/user-channel.enum';
import { Public } from '../../../common/decorators/public.decorator';
import { RoleName } from '../../../common/enums';

const REFRESH_COOKIE_NAME = 'phaos_refresh_token';

function lireCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    try { return decodeURIComponent(part.slice(separator + 1).trim()); } catch { return undefined; }
  }
  return undefined;
}

@Controller('api/v1/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly channelService: ChannelService,
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
    private readonly passwordResetService: PasswordResetService,
  ) {}

  private refreshCookieOptions(): CookieOptions {
    const sameSiteValue = (this.configService.get<string>('auth.cookieSameSite') || 'lax').toLowerCase();
    const sameSite: CookieOptions['sameSite'] = sameSiteValue === 'none' || sameSiteValue === 'strict'
      ? sameSiteValue
      : 'lax';
    return {
      httpOnly: true,
      secure: this.configService.get<string>('app.nodeEnv') === 'production' ||
        this.configService.get<string>('auth.cookieSecure')?.toLowerCase() === 'true',
      sameSite,
      path: '/api/v1/auth',
    };
  }

  /**
   * POST /api/v1/auth/login
   * Authentification et retour des jetons JWT (access_token, refresh_token) et du profil utilisateur.
   */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) response: Response) {
    const ipAddress = req.ip || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    const rawHeader = req.headers['x-channel'];
    // Reject multiple header values
    if (Array.isArray(rawHeader)) {
      throw new ForbiddenException('Multiple x-channel headers are not allowed.');
    }
    const channelHeader = typeof rawHeader === 'string' ? rawHeader : undefined;
    const channel: UserChannel = this.channelService.parseHeader(channelHeader);
    const result = await this.authService.login(dto, channel, ipAddress, userAgent);
    if (channel === UserChannel.WEB) {
      response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
        ...this.refreshCookieOptions(),
        expires: result.refreshExpiresAt,
      });
    }
    const mobileTokens = channel === UserChannel.MOBILE
      ? { refresh_token: result.refreshToken, refreshToken: result.refreshToken }
      : {};
    const data = { accessToken: result.accessToken, user: result.user, ...mobileTokens };
    return {
      success: true,
      message: 'Authentification réussie.',
      access_token: result.accessToken,
      accessToken: result.accessToken,
      ...mobileTokens,
      user: result.user,
      profil: result.user,
      data,
    };
  }

  /**
   * POST /api/v1/auth/login-pin
   * Authentification mobile par téléphone + code PIN (Agent terrain & Revendeur).
   */
  @Public()
  @Post('login-pin')
  @HttpCode(HttpStatus.OK)
  async loginPin(
    @Body() dto: LoginPinDto,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const ipAddress = req.ip || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    const rawHeader = req.headers['x-channel'];
    if (Array.isArray(rawHeader)) {
      throw new ForbiddenException('Multiple x-channel headers are not allowed.');
    }
    const channelHeader = typeof rawHeader === 'string' ? rawHeader : 'MOBILE';
    const channel: UserChannel = this.channelService.parseHeader(channelHeader);
    const result = await this.authService.loginByPin(dto, channel, ipAddress, userAgent);
    if (channel === UserChannel.WEB) {
      response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
        ...this.refreshCookieOptions(),
        expires: result.refreshExpiresAt,
      });
    }
    const mobileTokens =
      channel === UserChannel.MOBILE
        ? { refresh_token: result.refreshToken, refreshToken: result.refreshToken }
        : {};
    const data = { accessToken: result.accessToken, user: result.user, ...mobileTokens };
    return {
      success: true,
      message: 'Authentification PIN réussie.',
      access_token: result.accessToken,
      accessToken: result.accessToken,
      ...mobileTokens,
      user: result.user,
      profil: result.user,
      data,
    };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: Request, @Res({ passthrough: true }) response: Response) {
    const ipAddress = req.ip || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    const rawHeader = req.headers['x-channel'];
    if (Array.isArray(rawHeader)) {
      throw new ForbiddenException('Multiple x-channel headers are not allowed.');
    }
    const channel = this.channelService.parseHeader(typeof rawHeader === 'string' ? rawHeader : undefined);
    const refreshToken = channel === UserChannel.WEB
      ? (dto?.refreshToken || lireCookie(req, REFRESH_COOKIE_NAME))
      : dto?.refreshToken;
    if (!refreshToken) {
      throw new UnauthorizedException(
        channel === UserChannel.WEB
          ? 'Cookie de renouvellement Web absent.'
          : 'Refresh token Mobile manquant.',
      );
    }
    const result = await this.authService.refresh(refreshToken, ipAddress, userAgent, channel);
    if (channel === UserChannel.WEB) {
      response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
        ...this.refreshCookieOptions(),
        expires: result.refreshExpiresAt,
      });
    }
    const mobileTokens = channel === UserChannel.MOBILE
      ? { refresh_token: result.refreshToken, refreshToken: result.refreshToken }
      : {};
    const data = { accessToken: result.accessToken, user: result.user, ...mobileTokens };
    return {
      success: true,
      message: 'Jeton renouvelé avec succès.',
      access_token: result.accessToken,
      accessToken: result.accessToken,
      ...mobileTokens,
      user: result.user,
      data,
    };
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async logout(
    @Body() dto: RefreshTokenDto,
    @CurrentUser() user: User,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const ipAddress = req.ip || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    const refreshToken = dto?.refreshToken || lireCookie(req, REFRESH_COOKIE_NAME);
    const jwtPayload = (user as User & { tokenPayload?: { sid?: string } }).tokenPayload;
    try {
      const result = await this.authService.logout(refreshToken, user.id, ipAddress, userAgent, jwtPayload?.sid);
      return { success: true, ...result };
    } finally {
      response.clearCookie(REFRESH_COOKIE_NAME, this.refreshCookieOptions());
    }
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMe(@CurrentUser() user: User) {
    const profile = await this.authService.getMe(user.id);
    return {
      success: true,
      data: profile,
    };
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentUser() user: User,
    @Req() req: Request,
  ) {
    const ipAddress = req.ip || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    const result = await this.authService.changePassword(user.id, dto, ipAddress, userAgent);
    return {
      success: true,
      ...result,
    };
  }

  /**
   * POST /api/v1/auth/password/forgot
   * « Mot de passe oublié » (Responsable entreprise, Ministère) : envoie un lien
   * de création d'un nouveau mot de passe. Réponse identique que le compte
   * existe ou non.
   */
  @Public()
  @Post('password/forgot')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    const ipAddress = req.ip || req.socket.remoteAddress;
    const result = await this.passwordResetService.demanderReinitialisation(dto.email, ipAddress);
    return { success: true, ...result };
  }

  /**
   * GET /api/v1/auth/password/reset/verify?token=...
   * Vérifie qu'un lien de réinitialisation est encore utilisable.
   */
  @Public()
  @Get('password/reset/verify')
  async verifyResetToken(@Query('token') token: string) {
    const data = await this.passwordResetService.verifierJeton(token ?? '');
    return { success: true, data };
  }

  /**
   * POST /api/v1/auth/password/reset
   * Enregistre le nouveau mot de passe et ferme toutes les sessions du compte.
   */
  @Public()
  @Post('password/reset')
  @HttpCode(HttpStatus.OK)
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const ipAddress = req.ip || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    const result = await this.passwordResetService.reinitialiser(
      dto.token,
      dto.nouveau_mot_de_passe,
      ipAddress,
      userAgent,
    );
    // Une éventuelle session ouverte dans ce navigateur ne doit pas survivre.
    response.clearCookie(REFRESH_COOKIE_NAME, this.refreshCookieOptions());
    return { success: true, ...result };
  }

  /**
   * POST /api/v1/auth/users
   * Réservé au Superadmin — crée un compte utilisateur avec un mot de passe
   * temporaire auto-généré, retourné une seule fois dans la réponse 201.
   */
  @Post('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.CREATED)
  async createUser(
    @Body() dto: CreateUserByAdminDto,
    @CurrentUser() user: User,
  ) {
    const result = await this.usersService.createByAdmin(dto, user.id);
    return {
      success: true,
      message: 'Compte utilisateur créé avec succès.',
      data: {
        utilisateur: serialiserUtilisateur(result.utilisateur),
        mot_de_passe_temporaire: result.motDePasseTemporaire,
        email_envoye: result.emailEnvoye,
        ...(result.erreurEmail ? { erreur_email: result.erreurEmail } : {}),
      },
    };
  }

  /**
   * POST /api/v1/auth/entreprises
   * Crée l'entreprise, synchronise le tiers Dolibarr et crée le compte du
   * responsable entreprise rattaché — en une seule opération.
   */
  @Post('entreprises')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.CREATED)
  async createEnterpriseWithManager(
    @Body() dto: CreateEnterpriseWithManagerDto,
    @CurrentUser() user: User,
  ) {
    const result = await this.usersService.createEnterpriseWithManager(dto, user.id);
    return {
      success: true,
      message: 'Entreprise synchronisée et responsable créé avec succès.',
      data: {
        entreprise: result.organisation,
        utilisateur: serialiserUtilisateur(result.utilisateur),
        mot_de_passe_temporaire: result.motDePasseTemporaire,
        dolibarr_tiers_id: result.organisation.dolibarrTiersId,
        email_envoye: result.emailEnvoye,
        ...(result.erreurEmail ? { erreur_email: result.erreurEmail } : {}),
      },
    };
  }
}
