import type { HostCodeData } from '../types/index.js';
import type { RedisStore } from '../store/RedisStore.js';

const HOST_TTL_SECONDS = 86400;

export class PresenceService {
  constructor(private redis: RedisStore) {}

  async setHostOnline(
    code: string,
    deviceId: string,
    hostname: string,
    os: string
  ): Promise<void> {
    const data: HostCodeData = {
      deviceId,
      hostname,
      os,
      connectedAt: new Date().toISOString(),
    };
    await this.redis.setHostByCode(code, data, HOST_TTL_SECONDS);
  }

  async refreshHostTTL(code: string): Promise<void> {
    await this.redis.refreshHostCodeTTL(code, HOST_TTL_SECONDS);
  }

  async removeHost(code: string): Promise<void> {
    await this.redis.deleteHostByCode(code);
  }

  async getHostStatus(code: string): Promise<HostCodeData | null> {
    return this.redis.getHostByCode(code);
  }

  async isHostOnline(code: string): Promise<boolean> {
    return this.redis.isHostOnline(code);
  }
}
