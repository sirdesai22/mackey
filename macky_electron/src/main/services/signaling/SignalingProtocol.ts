export type SignalingMessage =
  | { type: 'register-host'; code: string; deviceId: string; os: string; hostname: string }
  | { type: 'heartbeat' }
  | { type: 'answer'; sdp: string; toSessionId: string }
  | { type: 'ice'; candidate: string; toSessionId: string }
  // Incoming from server
  | { type: 'registered'; code: string }
  | { type: 'offer'; sdp: string; fromSessionId: string }
  | { type: 'incoming-connection'; sessionId: string }
  | { type: 'mobile-disconnected' }
  | { type: 'error'; code: string };

export function parseSignalingMessage(raw: string): SignalingMessage | null {
  try {
    return JSON.parse(raw) as SignalingMessage;
  } catch {
    return null;
  }
}
