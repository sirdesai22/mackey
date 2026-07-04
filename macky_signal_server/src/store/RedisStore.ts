import { Redis } from 'ioredis';
import type { HostCodeData } from '../types/index.js';

const REDIS_PREFIX = 'macky:';

export class RedisStore {
  private client: Redis;

  constructor(url: string) {
    this.client = new Redis(url, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times: number) => {
        if (times > 3) return null;
        return Math.min(times * 100, 3000);
      },
    });

    this.client.on('error', (err: unknown) => {
      console.error('Redis connection failure', err);
    });
  }

  async close(): Promise<void> {
    await this.client.quit();
  }

  async ping(): Promise<boolean> {
    const result = await this.client.ping();
    return result === 'PONG';
  }

  // ─── Host by Code ──────────────────────────────────────────────────────────
  async setHostByCode(
    code: string,
    data: HostCodeData,
    ttlSeconds = 86400
  ): Promise<void> {
    const key = `${REDIS_PREFIX}host:code:${code}`;
    await this.client.setex(key, ttlSeconds, JSON.stringify(data));
  }

  async getHostByCode(code: string): Promise<HostCodeData | null> {
    const key = `${REDIS_PREFIX}host:code:${code}`;
    const data = await this.client.get(key);
    if (!data) return null;
    return JSON.parse(data) as HostCodeData;
  }

  async refreshHostCodeTTL(code: string, ttlSeconds = 86400): Promise<void> {
    const key = `${REDIS_PREFIX}host:code:${code}`;
    const exists = await this.client.exists(key);
    if (exists) {
      await this.client.expire(key, ttlSeconds);
    }
  }

  async deleteHostByCode(code: string): Promise<void> {
    const key = `${REDIS_PREFIX}host:code:${code}`;
    await this.client.del(key);
  }

  async isHostOnline(code: string): Promise<boolean> {
    const key = `${REDIS_PREFIX}host:code:${code}`;
    const exists = await this.client.exists(key);
    return exists === 1;
  }
}
