import type { FastifyBaseLogger } from 'fastify';
import type { WSConnection } from '../ws/WSConnection.js';
import { WSManager } from '../ws/WSManager.js';
import { checkWsOfferLimit } from '../middleware/rateLimiter.js';
import type { z } from 'zod';
import type { AnswerSchema, OfferSchema } from '../types/index.js';

export function handleOffer(
  conn: WSConnection,
  msg: z.infer<typeof OfferSchema>,
  log: FastifyBaseLogger
): void {
  if (!checkWsOfferLimit(conn.socketId)) {
    conn.send({ type: 'error', code: 'rate-limited' });
    return;
  }

  const manager = WSManager.getInstance();
  const host = manager.hosts.get(msg.targetCode);

  if (!host) {
    conn.send({ type: 'error', code: 'host-offline' });
    return;
  }

  const roomId = `${msg.targetCode}:${msg.sessionId}`;
  manager.rooms.set(roomId, {
    hostCode: msg.targetCode,
    mobileSessionId: msg.sessionId,
  });

  host.send({
    type: 'offer',
    sdp: msg.sdp,
    fromSessionId: msg.sessionId,
  });

  log.info({ targetCode: msg.targetCode, sessionId: msg.sessionId }, 'Offer relayed');
}

export function handleAnswer(
  conn: WSConnection,
  msg: z.infer<typeof AnswerSchema>,
  log: FastifyBaseLogger
): void {
  const manager = WSManager.getInstance();
  const mobile = manager.mobiles.get(msg.toSessionId);

  if (!mobile) {
    conn.send({ type: 'error', code: 'peer-not-found' });
    return;
  }

  mobile.send({ type: 'answer', sdp: msg.sdp });
  log.info({ toSessionId: msg.toSessionId }, 'Answer relayed');
}

export function handleIce(
  _conn: WSConnection,
  msg: { type: 'ice'; candidate: unknown; toSessionId?: string; targetCode?: string },
  _log: FastifyBaseLogger
): void {
  const manager = WSManager.getInstance();

  if (msg.toSessionId) {
    const mobile = manager.mobiles.get(msg.toSessionId);
    if (mobile) {
      mobile.send({ type: 'ice', candidate: msg.candidate });
    }
  } else if (msg.targetCode) {
    const host = manager.hosts.get(msg.targetCode);
    if (host) {
      host.send({ type: 'ice', candidate: msg.candidate });
    }
  }
}
