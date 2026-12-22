import { UnauthorizedException } from '@nestjs/common';

jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  InjectDataSource: () => () => undefined,
}));
jest.mock('typeorm', () => ({ MoreThan: (value: Date) => ({ $gt: value }) }));
jest.mock('./entities/user-session.entity', () => ({ UserSession: class UserSession {} }));

import { SessionsService } from './sessions.service';

describe('SessionsService.rotateSession', () => {
  const execute = jest.fn();
  const builder = {
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    returning: jest.fn().mockReturnThis(),
    execute,
  };
  const storedSession = { id: 'replacement-session' };
  const repository = {
    create: jest.fn((value) => value),
    save: jest.fn().mockResolvedValue(storedSession),
  };
  const manager = {
    createQueryBuilder: jest.fn(() => builder),
    getRepository: jest.fn(() => repository),
  };
  const dataSource = { transaction: jest.fn((callback) => callback(manager)) };

  beforeEach(() => {
    jest.clearAllMocks();
    execute.mockResolvedValue({ raw: [{ id: 'consumed-session' }] });
    repository.save.mockResolvedValue(storedSession);
  });

  it('atomically consumes the old token by hash and persists exactly one replacement', async () => {
    const service = new SessionsService({} as any, dataSource as any);
    const result = await service.rotateSession('user-id', 'old-refresh', 'new-refresh', new Date());

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(builder.andWhere).toHaveBeenCalledWith('"isRevoked" = false');
    expect(builder.andWhere).toHaveBeenCalledWith('"expiresAt" > NOW()');
    expect(builder.andWhere).toHaveBeenCalledWith('"refreshTokenHash" = :refreshTokenHash', {
      refreshTokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(repository.save).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(repository.create.mock.calls[0][0])).not.toContain('new-refresh');
    expect(result).toBe(storedSession);
  });

  it('rejects a refresh token already consumed by another request', async () => {
    execute.mockResolvedValueOnce({ raw: [] });
    const service = new SessionsService({} as any, dataSource as any);

    await expect(service.rotateSession('user-id', 'old-refresh', 'new-refresh', new Date()))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(repository.save).not.toHaveBeenCalled();
  });
});
