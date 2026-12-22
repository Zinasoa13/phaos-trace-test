import { UnauthorizedException } from '@nestjs/common';

jest.mock('@nestjs/passport', () => ({
  PassportStrategy: () => class { constructor(_options: unknown) {} },
}));
jest.mock('./token.service', () => ({
  JWT_AUDIENCE: 'phaos-trace-api',
  JWT_ISSUER: 'phaos-trace',
}));
jest.mock('../users/users.service', () => ({ UsersService: class UsersService {} }));
jest.mock('../roles/roles.service', () => ({ RolesService: class RolesService {} }));
jest.mock('../sessions/sessions.service', () => ({ SessionsService: class SessionsService {} }));

import { JwtStrategy } from './jwt.strategy';

const payload = {
  sub: 'user-id', sid: 'session-id', jti: 'access-id', token_use: 'access',
  role: 'AGENT_TERRAIN', permissions: ['products.read'], exp: 2_000_000_000, iat: 1_999_999_000,
};

describe('JwtStrategy', () => {
  const users = { findById: jest.fn() };
  const roles = { getRolePermissions: jest.fn() };
  const sessions = { isSessionActive: jest.fn() };
  let strategy: JwtStrategy;

  beforeEach(() => {
    jest.clearAllMocks();
    strategy = new JwtStrategy({ get: jest.fn().mockReturnValue('test-secret') } as any, users as any, roles as any, sessions as any);
    users.findById.mockResolvedValue({ id: 'user-id', isActive: true, isSuspended: false, roleId: 'role-id' });
    roles.getRolePermissions.mockResolvedValue(['products.read']);
    sessions.isSessionActive.mockResolvedValue(true);
  });

  it('rejects tokens missing required session or use claims', async () => {
    await expect(strategy.validate({ ...payload, sid: undefined } as any)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(strategy.validate({ ...payload, token_use: 'refresh' } as any)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(sessions.isSessionActive).not.toHaveBeenCalled();
  });

  it('rejects a revoked session before looking up the user', async () => {
    sessions.isSessionActive.mockResolvedValue(false);
    await expect(strategy.validate(payload as any)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(sessions.isSessionActive).toHaveBeenCalledWith('user-id', 'session-id');
    expect(users.findById).not.toHaveBeenCalled();
  });

  it('rejects disabled accounts and uses current permissions for active users', async () => {
    users.findById.mockResolvedValueOnce({ id: 'user-id', isActive: false, isSuspended: false });
    await expect(strategy.validate(payload as any)).rejects.toBeInstanceOf(UnauthorizedException);

    const authenticatedUser = await strategy.validate(payload as any);
    expect(authenticatedUser.permissions).toEqual(['products.read']);
    expect(authenticatedUser.tokenPayload).toEqual(payload);
  });
});
