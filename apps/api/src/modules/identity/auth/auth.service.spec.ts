import { UnauthorizedException } from '@nestjs/common';

jest.mock('../users/users.service', () => ({ UsersService: class UsersService {} }));
jest.mock('../roles/roles.service', () => ({ RolesService: class RolesService {} }));
jest.mock('../../../infrastructure/security/password-hasher.service', () => ({ PasswordHasherService: class PasswordHasherService {} }));
jest.mock('./token.service', () => ({ TokenService: class TokenService {} }));
jest.mock('../sessions/sessions.service', () => ({ SessionsService: class SessionsService {} }));
jest.mock('../../audit/audit.service', () => ({ AuditService: class AuditService {} }));
jest.mock('../../../common/services/channel.service', () => ({ ChannelService: class ChannelService {} }));

import { AuthService } from './auth.service';

describe('AuthService session lifecycle', () => {
  const sessions = {
    validateSession: jest.fn(),
    revokeSession: jest.fn(),
    revokeAllUserSessions: jest.fn(),
    rotateSession: jest.fn(),
  };
  const auditService = { log: jest.fn() };
  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      { findById: jest.fn().mockResolvedValue({ id: 'user-id', isActive: true, isSuspended: false, roleId: 'role-id', role: { name: 'AGENT_TERRAIN' } }) } as any,
      { getRolePermissions: jest.fn().mockResolvedValue(['products.read']) } as any,
      {} as any,
      {
        verifyRefreshToken: jest.fn().mockResolvedValue({ sub: 'user-id', jti: 'old-jti', token_use: 'refresh' }),
        generateRefreshToken: jest.fn().mockResolvedValue({ token: 'next-refresh', expiresAt: new Date(Date.now() + 60_000) }),
        generateAccessToken: jest.fn().mockResolvedValue('next-access'),
      } as any,
      sessions as any,
      auditService as any,
      { ensureUserChannel: jest.fn() } as any,
    );
    sessions.rotateSession.mockResolvedValue({ id: 'new-session-id' });
    sessions.revokeSession.mockResolvedValue(undefined);
    auditService.log.mockResolvedValue(undefined);
  });

  it('rotates the refresh token and binds the new access token to the new session', async () => {
    const result = await service.refresh('old-refresh');

    expect(sessions.rotateSession).toHaveBeenCalledWith(
      'user-id', 'old-refresh', 'next-refresh', expect.any(Date), undefined, undefined, expect.any(String),
    );
    expect(result.accessToken).toBe('next-access');
    expect(result.refreshToken).toBe('next-refresh');
  });

  it('does not issue replacement tokens when a concurrent refresh lost the atomic rotation', async () => {
    sessions.rotateSession
      .mockResolvedValueOnce({ id: 'new-session-id' })
      .mockRejectedValueOnce(new UnauthorizedException('Session déjà renouvelée.'));

    const results = await Promise.allSettled([
      service.refresh('same-refresh'),
      service.refresh('same-refresh'),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
  });

  it('revokes the authenticated session on logout without requiring a refresh token', async () => {
    await expect(service.logout(undefined, 'user-id', undefined, undefined, 'session-id'))
      .resolves.toEqual({ message: 'Déconnexion effectuée avec succès.' });

    expect(sessions.revokeSession).toHaveBeenCalledWith('session-id', 'user-id');
    expect(sessions.validateSession).not.toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledTimes(1);
  });

  it('rejects a refresh for a disabled account and revokes all its sessions', async () => {
    const users = (service as any).usersService;
    users.findById.mockResolvedValueOnce({ id: 'user-id', isActive: false, isSuspended: false });

    await expect(service.refresh('old-refresh')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(sessions.revokeAllUserSessions).toHaveBeenCalledWith('user-id');
    expect(sessions.rotateSession).not.toHaveBeenCalled();
  });
});
