jest.mock('../users/entities/user.entity', () => ({ User: class User {} }));
jest.mock('../users/users.service', () => ({ UsersService: class UsersService {} }));
jest.mock('./auth.service', () => ({ AuthService: class AuthService {} }));
jest.mock('./password-reset.service', () => ({ PasswordResetService: class PasswordResetService {} }));
jest.mock('../../../common/services/channel.service', () => ({ ChannelService: class ChannelService {} }));
jest.mock('../../../common/guards/jwt-auth.guard', () => ({ JwtAuthGuard: class JwtAuthGuard {} }));
jest.mock('../../../common/guards/roles.guard', () => ({ RolesGuard: class RolesGuard {} }));

import { AuthController } from './auth.controller';
import { UserChannel } from '../../../common/enums/user-channel.enum';

describe('AuthController refresh token transport', () => {
  const authService = {
    login: jest.fn(),
    refresh: jest.fn(),
  };
  const channelService = { parseHeader: jest.fn() };
  const usersService = {};
  const configService = {
    get: jest.fn((key: string) => key === 'app.nodeEnv' ? 'development' : key === 'auth.cookieSameSite' ? 'lax' : 'false'),
  };
  const response = { cookie: jest.fn(), clearCookie: jest.fn() };
  const request = (channel: string, cookie?: string) => ({
    headers: { 'x-channel': channel, ...(cookie ? { cookie } : {}) },
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
  }) as any;

  beforeEach(() => {
    jest.clearAllMocks();
    channelService.parseHeader.mockImplementation((value: string) => value === 'WEB' ? UserChannel.WEB : UserChannel.MOBILE);
  });

  it('sets a HttpOnly Web refresh cookie at login without returning the refresh token in JSON', async () => {
    authService.login.mockResolvedValue({
      accessToken: 'access', refreshToken: 'refresh-secret', refreshExpiresAt: new Date(Date.now() + 60_000), user: { id: 'u1' },
    });
    const controller = new AuthController(authService as any, channelService as any, usersService as any, configService as any, {} as any);

    const result = await controller.login({} as any, request('WEB'), response as any);

    expect(channelService.parseHeader).toHaveBeenCalledWith('WEB');
    expect(response.cookie).toHaveBeenCalledWith('phaos_refresh_token', 'refresh-secret', expect.objectContaining({
      httpOnly: true, sameSite: 'lax', secure: false, path: '/api/v1/auth',
    }));
    expect(result).not.toHaveProperty('refreshToken');
    expect(result).not.toHaveProperty('data.refreshToken');
  });

  it('reads the Web HttpOnly cookie on refresh and rotates it', async () => {
    authService.refresh.mockResolvedValue({
      accessToken: 'next-access', refreshToken: 'next-refresh-secret', refreshExpiresAt: new Date(Date.now() + 60_000), user: { id: 'u1' },
    });
    const controller = new AuthController(authService as any, channelService as any, usersService as any, configService as any, {} as any);

    await controller.refresh({} as any, request('WEB', 'other=x; phaos_refresh_token=old-refresh-secret'), response as any);

    expect(authService.refresh).toHaveBeenCalledWith('old-refresh-secret', '127.0.0.1', undefined, UserChannel.WEB);
    expect(response.cookie).toHaveBeenCalledWith('phaos_refresh_token', 'next-refresh-secret', expect.any(Object));
  });

  it('reads and returns the rotated refresh token for the Mobile body channel', async () => {
    authService.refresh.mockResolvedValue({
      accessToken: 'next-access', refreshToken: 'next-refresh-secret', refreshExpiresAt: new Date(Date.now() + 60_000), user: { id: 'u1' },
    });
    const controller = new AuthController(authService as any, channelService as any, usersService as any, configService as any, {} as any);

    const result = await controller.refresh({ refreshToken: 'mobile-refresh' } as any, request('MOBILE'), response as any);

    expect(authService.refresh).toHaveBeenCalledWith('mobile-refresh', '127.0.0.1', undefined, UserChannel.MOBILE);
    expect(result).toHaveProperty('refresh_token', 'next-refresh-secret');
    expect(response.cookie).not.toHaveBeenCalled();
  });

  it('reports which channel credential source is absent without logging a token', async () => {
    const controller = new AuthController(authService as any, channelService as any, usersService as any, configService as any, {} as any);

    await expect(controller.refresh({} as any, request('WEB'), response as any))
      .rejects.toThrow('Cookie de renouvellement Web absent.');
    await expect(controller.refresh({} as any, request('MOBILE'), response as any))
      .rejects.toThrow('Refresh token Mobile manquant.');
    expect(authService.refresh).not.toHaveBeenCalled();
  });
});
