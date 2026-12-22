import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { User } from '../users/entities/user.entity';

export const JWT_ISSUER = 'phaos-trace';
export const JWT_AUDIENCE = 'phaos-trace-api';

export interface JwtPayload {
  sub: string;
  id: string;
  sid: string;
  jti: string;
  token_use: 'access';
  iat?: number;
  exp?: number;
  username: string;
  email: string;
  role: string;
  subRole?: string;
  sous_role?: string;
  dolibarrTiersId?: string | null;
  dolibarr_tiers_id?: string | null;
  organizationId?: string;
  organization?: { id: string; name: string; code?: string; type?: string } | null;
  permissions: string[];
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  token_use: 'refresh';
  iat?: number;
  exp?: number;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async generateAccessToken(user: User, permissions: string[], sessionId: string): Promise<string> {
    const payload: JwtPayload = {
      sub: user.id,
      id: user.id,
      sid: sessionId,
      jti: crypto.randomUUID(),
      token_use: 'access',
      username: user.username,
      email: user.email,
      role: user.role?.name || (user as any).roleName || 'UNKNOWN',
      subRole: user.subRole,
      sous_role: user.subRole,
      dolibarrTiersId: user.dolibarrTiersId,
      dolibarr_tiers_id: user.dolibarrTiersId,
      organizationId: user.organizationId,
      organization: user.organization
        ? { id: user.organization.id, name: user.organization.name, code: user.organization.code, type: user.organization.type }
        : null,
      permissions,
    };
    return this.jwtService.signAsync(payload as any, {
      secret: this.configService.get<string>('jwt.accessSecret', 'phaos_access_secret_token_secure_key_2026_trace'),
      algorithm: 'HS256',
      expiresIn: this.configService.get<string>('jwt.accessExpiresIn', '30m') as any,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  }

  async generateRefreshToken(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const payload: RefreshTokenPayload = {
      sub: userId,
      jti: crypto.randomUUID(),
      token_use: 'refresh',
    };
    const token = await this.jwtService.signAsync(payload as any, {
      secret: this.configService.get<string>('jwt.refreshSecret', 'phaos_refresh_secret_token_secure_key_2026_trace'),
      algorithm: 'HS256',
      expiresIn: this.configService.get<string>('jwt.refreshExpiresIn', '7d') as any,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    const signedPayload = this.jwtService.decode(token) as RefreshTokenPayload | null;
    if (!signedPayload?.exp || signedPayload.token_use !== 'refresh') {
      throw new UnauthorizedException('Expiration du refresh token invalide.');
    }
    return { token, expiresAt: new Date(signedPayload.exp * 1000) };
  }

  async verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
    const secret = this.configService.get<string>('jwt.refreshSecret', 'phaos_refresh_secret_token_secure_key_2026_trace');
    try {
      const payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(token, {
        secret,
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (!payload.sub || !payload.jti || payload.token_use !== 'refresh' || !payload.exp) {
        throw new UnauthorizedException('Claims du refresh token invalides.');
      }
      return payload;
    } catch {
      // One-time compatibility for refresh JWTs issued before issuer/audience/token_use claims.
      // The session table hash still has to match and is atomically consumed by rotateSession.
      try {
        const legacy = await this.jwtService.verifyAsync<Partial<RefreshTokenPayload>>(token, {
          secret,
          algorithms: ['HS256'],
        });
        if (!legacy.sub || !legacy.jti || !legacy.exp || legacy.token_use) {
          throw new UnauthorizedException('Claims du refresh token invalides.');
        }
        return { sub: legacy.sub, jti: legacy.jti, exp: legacy.exp, token_use: 'refresh' };
      } catch {
        throw new UnauthorizedException('Refresh token invalide ou expiré.');
      }
    }
  }
}
