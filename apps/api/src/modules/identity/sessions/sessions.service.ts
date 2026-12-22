import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, MoreThan, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { UserSession } from './entities/user-session.entity';

@Injectable()
export class SessionsService {
  constructor(
    @InjectRepository(UserSession)
    private readonly sessionRepository: Repository<UserSession>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async createSession(
    userId: string,
    refreshToken: string,
    expiresAt: Date,
    ipAddress?: string,
    userAgent?: string,
    sessionId?: string,
  ): Promise<UserSession> {
    return this.sessionRepository.save(this.sessionRepository.create({
      ...(sessionId ? { id: sessionId } : {}),
      userId,
      refreshTokenHash: this.hashToken(refreshToken),
      ipAddress,
      userAgent,
      isRevoked: false,
      expiresAt,
    }));
  }

  /** Atomically consumes one refresh token and stores its replacement. */
  async rotateSession(
    userId: string,
    oldRefreshToken: string,
    newRefreshToken: string,
    expiresAt: Date,
    ipAddress?: string,
    userAgent?: string,
    newSessionId?: string,
  ): Promise<UserSession> {
    return this.dataSource.transaction(async (manager) => {
      const consumed = await manager
        .createQueryBuilder()
        .update(UserSession)
        .set({ isRevoked: true })
        .where('"userId" = :userId', { userId })
        .andWhere('"refreshTokenHash" = :refreshTokenHash', {
          refreshTokenHash: this.hashToken(oldRefreshToken),
        })
        .andWhere('"isRevoked" = false')
        .andWhere('"expiresAt" > NOW()')
        .returning(['id'])
        .execute();

      const consumedId = consumed.raw?.[0]?.id as string | undefined;
      if (!consumedId) {
        throw new UnauthorizedException('Session invalide, expirée ou déjà renouvelée.');
      }

      const repository = manager.getRepository(UserSession);
      return repository.save(repository.create({
        ...(newSessionId ? { id: newSessionId } : {}),
        userId,
        refreshTokenHash: this.hashToken(newRefreshToken),
        ipAddress,
        userAgent,
        isRevoked: false,
        expiresAt,
      }));
    });
  }

  async validateSession(userId: string, refreshToken: string): Promise<UserSession> {
    const session = await this.sessionRepository.findOne({
      where: {
        userId,
        refreshTokenHash: this.hashToken(refreshToken),
        isRevoked: false,
        expiresAt: MoreThan(new Date()),
      },
      relations: { user: { role: true, organization: true } },
    });
    if (!session) throw new UnauthorizedException('Session invalide, expirée ou révoquée.');
    return session;
  }

  async isSessionActive(userId: string, sessionId: string): Promise<boolean> {
    return Boolean(await this.sessionRepository.findOne({
      select: { id: true },
      where: { id: sessionId, userId, isRevoked: false, expiresAt: MoreThan(new Date()) },
    }));
  }

  async revokeSession(sessionId: string, userId?: string): Promise<void> {
    await this.sessionRepository.update(
      userId ? { id: sessionId, userId, isRevoked: false } : { id: sessionId, isRevoked: false },
      { isRevoked: true },
    );
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    await this.sessionRepository.update({ userId, isRevoked: false }, { isRevoked: true });
  }
}
