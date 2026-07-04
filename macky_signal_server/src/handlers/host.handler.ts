import type { FastifyBaseLogger } from 'fastify';
import type { WSConnection } from '../ws/WSConnection.js';
import { WSManager } from '../ws/WSManager.js';
import { getAppContext } from '../context.js';
import type { z } from 'zod';
import type { RegisterHostSchema } from '../types/index.js';

export function handleRegisterHost(
  conn: WSConnection,
  msg: z.infer<typeof RegisterHostSchema>,
  log: FastifyBaseLogger
): void {
  const manager = WSManager.getInstance();
  const { presence } = getAppContext();

  const existingHost = manager.hosts.get(msg.code);
  if (existingHost && existingHost.socketId !== conn.socketId) {
    existingHost.close(4003, 'replaced');
    manager.removeConnection(existingHost);
  }

  manager.moveFromPendingToHost(conn, msg.code);
  conn.send({ type: 'registered', code: msg.code });
  log.info(
    { code: msg.code, hostname: msg.hostname, os: msg.os },
    'Host registered'
  );

  presence
    .setHostOnline(msg.code, msg.deviceId, msg.hostname, msg.os)
    .catch((err) => {
      log.error({ err }, 'Failed to set host online (Redis best-effort)');
    });
}

export function handleHeartbeat(
  conn: WSConnection,
  log: FastifyBaseLogger
): void {
  const code = conn.hostCode;
  if (!code) {
    conn.send({ type: 'error', code: 'invalid-message' });
    return;
  }

  conn.send({ type: 'heartbeat-ack' });

  const { presence } = getAppContext();
  presence.refreshHostTTL(code).catch((err) => {
    log.error({ err }, 'Failed to refresh host TTL (Redis best-effort)');
  });
}
