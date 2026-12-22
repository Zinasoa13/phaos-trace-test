import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { RolesService } from '../roles/roles.service';
import { SessionsService } from '../sessions/sessions.service';
import { JWT_AUDIENCE, JWT_ISSUER, JwtPayload } from './token.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
    private readonly rolesService: RolesService,
    private readonly sessionsService: SessionsService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>(
        'jwt.accessSecret',
        'phaos_access_secret_token_secure_key_2026_trace',
      ),
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  }

  async validate(payload: JwtPayload) {
    const userId = payload?.sub;
    if (!userId || !payload.sid || !payload.jti || payload.token_use !== 'access' ||
      !payload.role || !Array.isArray(payload.permissions) || !payload.exp || !payload.iat) {
      throw new UnauthorizedException('Jeton JWT invalide : claims requis manquants.');
    }
    if (!(await this.sessionsService.isSessionActive(userId, payload.sid))) {
      throw new UnauthorizedException('Session JWT révoquée ou expirée.');
    }

    const user = await this.usersService.findById(userId);

    if (!user) {
      throw new UnauthorizedException('Utilisateur introuvable.');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Ce compte utilisateur a été désactivé.');
    }

    if (user.isSuspended) {
      throw new UnauthorizedException('Ce compte utilisateur a été suspendu.');
    }

    const permissions = await this.rolesService.getRolePermissions(user.roleId);

    // Injection de l'utilisateur complet avec ses permissions et son payload JWT
    return {
      ...user,
      permissions,
      tokenPayload: payload,
    };
  }
}
