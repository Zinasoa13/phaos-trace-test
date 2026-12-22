import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { RoleName } from '../src/common/enums';
import { User } from '../src/modules/identity/users/entities/user.entity';
import {
  JWT_AUDIENCE,
  JWT_ISSUER,
  TokenService,
} from '../src/modules/identity/auth/token.service';
import { testCase } from './test-case';

describe('Module identity', () => {
  testCase('identity', 'émet un jeton d’accès lié au rôle et à la session', async () => {
    const signAsync = jest.fn().mockResolvedValue('signed-access-token');
    const jwtService = { signAsync } as unknown as JwtService;
    const configService = {
      get: jest.fn((_key: string, fallback: string) => fallback),
    } as unknown as ConfigService;
    const service = new TokenService(jwtService, configService);
    const user = new User();
    user.id = 'user-1';
    user.username = 'agent';
    user.email = 'agent@example.test';
    user.role = { name: RoleName.AGENT_TERRAIN } as never;
    user.organizationId = 'org-1';

    const token = await service.generateAccessToken(user, ['distribution:create'], 'session-1');

    expect(token).toBe('signed-access-token');
    expect(signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: 'user-1',
        sid: 'session-1',
        token_use: 'access',
        role: RoleName.AGENT_TERRAIN,
        permissions: ['distribution:create'],
      }),
      expect.objectContaining({ issuer: JWT_ISSUER, audience: JWT_AUDIENCE }),
    );
  });
});
