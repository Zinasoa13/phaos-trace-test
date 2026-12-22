import { Injectable, Inject, OnModuleDestroy, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redisClient: Redis) {}

  getClient(): Redis {
    return this.redisClient;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.redisClient.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.redisClient.set(key, value);
    }
  }

  async get(key: string): Promise<string | null> {
    return this.redisClient.get(key);
  }

  async del(key: string): Promise<number> {
    return this.redisClient.del(key);
  }

  async exists(key: string): Promise<boolean> {
    const result = await this.redisClient.exists(key);
    return result === 1;
  }

  async expire(key: string, seconds: number): Promise<boolean> {
    const result = await this.redisClient.expire(key, seconds);
    return result === 1;
  }

  // Blacklist / Révocation de tokens
  async revokeToken(tokenId: string, ttlSeconds: number): Promise<void> {
    await this.set(`blacklist:token:${tokenId}`, 'revoked', ttlSeconds);
  }

  async isTokenRevoked(tokenId: string): Promise<boolean> {
    return this.exists(`blacklist:token:${tokenId}`);
  }

  // Gestion des sessions utilisateur en cache
  async storeUserSession(userId: string, sessionId: string, ttlSeconds: number): Promise<void> {
    await this.redisClient.sadd(`user:sessions:${userId}`, sessionId);
    await this.redisClient.expire(`user:sessions:${userId}`, ttlSeconds);
  }

  async removeUserSession(userId: string, sessionId: string): Promise<void> {
    await this.redisClient.srem(`user:sessions:${userId}`, sessionId);
  }

  async getUserSessions(userId: string): Promise<string[]> {
    return this.redisClient.smembers(`user:sessions:${userId}`);
  }

  async onModuleDestroy() {
    this.logger.log('Fermeture de la connexion Redis...');
    await this.redisClient.quit();
  }
}
