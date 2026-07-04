import type { FastifyInstance } from 'fastify';
import { WSManager } from '../ws/WSManager.js';

export async function registerHealthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async (_req, reply) => {
    const manager = WSManager.getInstance();
    return reply.send({
      status: 'ok',
      uptime: process.uptime(),
      connectedHosts: manager.hosts.size,
      connectedMobiles: manager.mobiles.size,
    });
  });
}
