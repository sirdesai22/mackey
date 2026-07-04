import type { FastifyBaseLogger } from 'fastify';
import type { WSConnection } from '../ws/WSConnection.js';
import { WSManager } from '../ws/WSManager.js';
import { getAppContext } from '../context.js';
import type { z } from 'zod';
import type { ConnectRequestSchema } from '../types/index.js';

export function handleConnectRequest(
  conn: WSConnection,
  msg: z.infer<typeof ConnectRequestSchema>,
  log: FastifyBaseLogger
): void {
  const manager = WSManager.getInstance();
  const { presence } = getAppContext();

  manager.moveFromPendingToMobile(conn, msg.sessionId);

  const host = manager.hosts.get(msg.code);

  if (host) {
    host.send({ type: 'incoming-connection', sessionId: msg.sessionId });
    conn.send({ type: 'connecting', hostCode: msg.code });
    log.info({ code: msg.code, sessionId: msg.sessionId }, 'Connect request matched to online host');
    return;
  }

  presence
    .isHostOnline(msg.code)
    .then((online) => {
      if (!online) {
        conn.send({ type: 'error', code: 'host-offline' });
        log.warn({ code: msg.code }, 'Connect request to offline host');
      } else {
        conn.send({ type: 'error', code: 'host-offline' });
        log.warn({ code: msg.code }, 'Host in Redis but not connected via WS');
      }
    })
    .catch((err) => {
      log.error({ err }, 'Failed to check host status');
      conn.send({ type: 'error', code: 'internal-error' });
    });
}
