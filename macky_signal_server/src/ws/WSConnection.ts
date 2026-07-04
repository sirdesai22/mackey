import type { WebSocket } from 'ws';
import type { ConnectionRole } from '../types/index.js';

export class WSConnection {
  readonly ws: WebSocket;
  role: ConnectionRole;
  readonly connectedAt: Date;
  readonly socketId: string;

  hostCode?: string;
  sessionId?: string;

  constructor(ws: WebSocket, socketId: string) {
    this.ws = ws;
    this.role = 'pending';
    this.connectedAt = new Date();
    this.socketId = socketId;
  }

  send(msg: object): void {
    try {
      const payload = JSON.stringify(msg);
      if (this.ws.readyState === 1) {
        this.ws.send(payload);
      }
    } catch (err) {
      console.error('WS send error', err);
    }
  }

  close(code: number, reason: string): void {
    try {
      this.ws.close(code, reason);
    } catch {
      // ignore
    }
  }

  get durationMs(): number {
    return Date.now() - this.connectedAt.getTime();
  }
}
