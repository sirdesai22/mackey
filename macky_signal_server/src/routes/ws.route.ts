import type { FastifyInstance } from 'fastify';
import { WSManager } from '../ws/WSManager.js';
import { route } from '../ws/WSRouter.js';
import { getAppContext } from '../context.js';
import { cleanupWsRateLimit } from '../middleware/rateLimiter.js';

const PENDING_TIMEOUT_MS = 30_000;

export async function registerWsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/ws', { websocket: true }, (socket, req) => {
    const log = req.log;
    const manager = WSManager.getInstance();
    const conn = manager.createConnection(socket as import('ws').WebSocket);

    log.info({ ip: req.ip }, 'WS client connected');

    let pendingTimeout: ReturnType<typeof setTimeout> | null = setTimeout(
      () => {
        if (conn.role === 'pending') {
          log.info({ socketId: conn.socketId }, 'WS pending timeout');
          conn.close(4002, 'registration-timeout');
          manager.removeConnection(conn);
          cleanupWsRateLimit(conn.socketId);
        }
        pendingTimeout = null;
      },
      PENDING_TIMEOUT_MS
    );

    socket.on('message', (raw: Buffer | string) => {
      if (pendingTimeout && conn.role !== 'pending') {
        clearTimeout(pendingTimeout);
        pendingTimeout = null;
      }

      let parsed: unknown;
      try {
        const str = typeof raw === 'string' ? raw : raw.toString('utf8');
        parsed = JSON.parse(str);
      } catch {
        conn.send({ type: 'error', code: 'invalid-message' });
        return;
      }

      route(conn, parsed, log);
    });

    socket.on('close', () => {
      if (pendingTimeout) {
        clearTimeout(pendingTimeout);
      }

      const durationMs = conn.durationMs;
      const role = conn.role;

      if (role === 'host' && conn.hostCode) {
        const { presence } = getAppContext();
        presence.removeHost(conn.hostCode).catch((err) => {
          log.error({ err }, 'Failed to remove host from presence');
        });

        const roomInfo = manager.getRoomByHost(conn.hostCode);
        if (roomInfo) {
          const mobile = manager.mobiles.get(roomInfo.room.mobileSessionId);
          if (mobile) {
            mobile.send({ type: 'host-disconnected' });
          }
        }
      }

      if (role === 'mobile' && conn.sessionId) {
        const roomInfo = manager.getRoomByMobile(conn.sessionId);
        if (roomInfo) {
          const host = manager.hosts.get(roomInfo.room.hostCode);
          if (host) {
            host.send({ type: 'mobile-disconnected' });
          }
        }
      }

      manager.removeConnection(conn);
      cleanupWsRateLimit(conn.socketId);

      log.info({ role, durationMs }, 'WS client disconnected');
    });
  });
}
