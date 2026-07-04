import Fastify from 'fastify';
import fastifyWebsocket from '@fastify/websocket';
import { z } from 'zod';
import { registerHealthRoutes } from './routes/health.route.js';
import { registerWsRoutes } from './routes/ws.route.js';
import { RedisStore } from './store/RedisStore.js';
import { PresenceService } from './services/PresenceService.js';
import { setAppContext } from './context.js';
import { WSManager } from './ws/WSManager.js';

const EnvSchema = z.object({
  PORT: z.string().default('3000'),
  REDIS_URL: z.string().min(1),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error']).default('info'),
  NODE_ENV: z.string().default('development'),
});

export async function buildServer(): Promise<import('fastify').FastifyInstance> {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Invalid environment:', parsed.error.flatten());
    process.exit(1);
  }
  const env = parsed.data;
  const loggerConfig =
    env.NODE_ENV === 'development'
      ? {
          level: env.LOG_LEVEL,
          transport: { target: 'pino-pretty' as const, options: { colorize: true } },
        }
      : { level: env.LOG_LEVEL };

  const app = Fastify({ logger: loggerConfig });

  const redis = new RedisStore(env.REDIS_URL);
  const presence = new PresenceService(redis);

  setAppContext({ redis, presence });

  await app.register(fastifyWebsocket);
  await app.register(registerHealthRoutes);
  await app.register(registerWsRoutes);

  app.addHook('onClose', async () => {
    const manager = WSManager.getInstance();
    manager.closeAllConnections();
    await redis.close();
  });

  return app as unknown as import('fastify').FastifyInstance;
}
