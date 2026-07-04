interface WindowEntry {
  count: number;
  windowStart: number;
}

const wsOfferLimits = new Map<string, WindowEntry>();

const WS_OFFER_LIMIT = 10;
const WS_OFFER_WINDOW_MS = 60 * 1000;

function checkWsLimit(
  map: Map<string, WindowEntry>,
  connId: string,
  limit: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const entry = map.get(connId);
  if (!entry) {
    map.set(connId, { count: 1, windowStart: now });
    return true;
  }
  const elapsed = now - entry.windowStart;
  if (elapsed >= windowMs) {
    map.set(connId, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= limit) {
    return false;
  }
  entry.count++;
  return true;
}

export function checkWsOfferLimit(connId: string): boolean {
  return checkWsLimit(wsOfferLimits, connId, WS_OFFER_LIMIT, WS_OFFER_WINDOW_MS);
}

export function cleanupWsRateLimit(connId: string): void {
  wsOfferLimits.delete(connId);
}
