import { ArgumentsHost, ForbiddenException } from '@nestjs/common';
import { AuthExceptionFilter } from './auth-exception.filter';

describe('AuthExceptionFilter', () => {
  it('n’insère pas un objet cyclique dans le corps HTTP', () => {
    const cycle: Record<string, unknown> = {};
    cycle.message = cycle;
    cycle.socket = cycle;

    const response = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const request = {
      method: 'GET',
      path: '/api/v1/products/search',
      ip: '127.0.0.1',
    };
    const host = {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    } as unknown as ArgumentsHost;

    new AuthExceptionFilter().catch(new ForbiddenException(cycle), host);

    const body = response.json.mock.calls[0][0];
    expect(typeof body.message).toBe('string');
    expect(() => JSON.stringify(body)).not.toThrow();
  });
});
