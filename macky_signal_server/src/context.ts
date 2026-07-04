import type { RedisStore } from './store/RedisStore.js';
import type { PresenceService } from './services/PresenceService.js';

export interface AppContext {
  redis: RedisStore;
  presence: PresenceService;
}

let appContext: AppContext | null = null;

export function setAppContext(ctx: AppContext): void {
  appContext = ctx;
}

export function getAppContext(): AppContext {
  if (!appContext) {
    throw new Error('App context not initialized');
  }
  return appContext;
}
