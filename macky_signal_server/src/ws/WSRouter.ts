import type { FastifyBaseLogger } from 'fastify';
import type { WSConnection } from './WSConnection.js';
import {
  HostMessageSchema,
  MobileMessageSchema,
  RegisterHostSchema,
  ConnectRequestSchema,
} from '../types/index.js';
import { handleRegisterHost, handleHeartbeat } from '../handlers/host.handler.js';
import { handleConnectRequest } from '../handlers/mobile.handler.js';
import { handleOffer, handleAnswer, handleIce } from '../handlers/signaling.handler.js';

export function route(
  connection: WSConnection,
  rawMessage: unknown,
  log: FastifyBaseLogger
): void {
  if (typeof rawMessage !== 'object' || rawMessage === null) {
    connection.send({ type: 'error', code: 'invalid-message' });
    return;
  }

  const msg = rawMessage as Record<string, unknown>;
  const type = msg.type as string | undefined;

  if (!type) {
    connection.send({ type: 'error', code: 'invalid-message' });
    return;
  }

  try {
    // Already-registered host
    if (connection.role === 'host') {
      const parsed = HostMessageSchema.safeParse(rawMessage);
      if (!parsed.success) {
        connection.send({ type: 'error', code: 'invalid-message' });
        return;
      }
      routeHostMessage(connection, parsed.data, log);
      return;
    }

    // Already-registered mobile
    if (connection.role === 'mobile') {
      const parsed = MobileMessageSchema.safeParse(rawMessage);
      if (!parsed.success) {
        connection.send({ type: 'error', code: 'invalid-message' });
        return;
      }
      routeMobileMessage(connection, parsed.data, log);
      return;
    }

    // Pending connections: only register-host or connect-request allowed
    if (type === 'register-host') {
      const parsed = RegisterHostSchema.safeParse(rawMessage);
      if (!parsed.success) {
        connection.send({ type: 'error', code: 'invalid-message' });
        return;
      }
      handleRegisterHost(connection, parsed.data, log);
      return;
    }

    if (type === 'connect-request') {
      const parsed = ConnectRequestSchema.safeParse(rawMessage);
      if (!parsed.success) {
        connection.send({ type: 'error', code: 'invalid-message' });
        return;
      }
      handleConnectRequest(connection, parsed.data, log);
      return;
    }

    connection.send({ type: 'error', code: 'invalid-message' });
  } catch (err) {
    log.error({ err, type }, 'Error handling message');
    connection.send({ type: 'error', code: 'internal-error' });
  }
}

function routeHostMessage(
  conn: WSConnection,
  msg: ReturnType<typeof HostMessageSchema.parse>,
  log: FastifyBaseLogger
): void {
  switch (msg.type) {
    case 'register-host':
      handleRegisterHost(conn, msg, log);
      break;
    case 'heartbeat':
      handleHeartbeat(conn, log);
      break;
    case 'answer':
      handleAnswer(conn, msg, log);
      break;
    case 'ice':
      handleIce(conn, { type: 'ice', candidate: msg.candidate, toSessionId: msg.toSessionId }, log);
      break;
    default:
      conn.send({ type: 'error', code: 'invalid-message' });
  }
}

function routeMobileMessage(
  conn: WSConnection,
  msg: ReturnType<typeof MobileMessageSchema.parse>,
  log: FastifyBaseLogger
): void {
  switch (msg.type) {
    case 'connect-request':
      handleConnectRequest(conn, msg, log);
      break;
    case 'offer':
      handleOffer(conn, msg, log);
      break;
    case 'ice':
      handleIce(conn, { type: 'ice', candidate: msg.candidate, targetCode: msg.targetCode }, log);
      break;
    default:
      conn.send({ type: 'error', code: 'invalid-message' });
  }
}
