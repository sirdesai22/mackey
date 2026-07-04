import { EventEmitter } from 'events';
import * as os from 'os';
import WebSocket from 'ws';
import { parseSignalingMessage, type SignalingMessage } from './SignalingProtocol';

const HEARTBEAT_INTERVAL_MS = 60_000;

export type SignalingClientEvents = {
  connected: () => void;
  disconnected: (reason?: string) => void;
  offer: (sdp: string, fromSessionId: string) => void;
  ice: (candidate: string) => void;
  incomingConnection: (sessionId: string) => void;
  mobileDisconnected: () => void;
};

export class SignalingClient extends EventEmitter {
  private ws: WebSocket | null = null;
  private url: string;
  private code: string = '';
  private deviceId: string = '';
  private reconnectAttempts = 0;
  private maxReconnectDelay = 30_000;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private shouldReconnect = false;

  constructor(url: string) {
    super();
    this.url = url;
  }

  connect(code: string, deviceId: string): void {
    this.code = code;
    this.deviceId = deviceId;
    this.shouldReconnect = true;
    this.doConnect();
  }

  private getWsUrl(): string {
    let url = this.url;
    if (!url.includes('/ws')) {
      url = url.endsWith('/') ? `${url}ws` : `${url}/ws`;
    }
    return url;
  }

  private doConnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.stopHeartbeat();

    const wsUrl = this.getWsUrl();
    this.ws = new WebSocket(wsUrl);

    this.ws.on('open', () => {
      this.reconnectAttempts = 0;
      this.send({
        type: 'register-host',
        code: this.code,
        deviceId: this.deviceId,
        os: process.platform,
        hostname: os.hostname(),
      });
      this.startHeartbeat();
      this.emit('connected');
    });

    this.ws.on('message', (data: Buffer | string) => {
      const raw = typeof data === 'string' ? data : data.toString();
      const msg = parseSignalingMessage(raw);
      if (!msg) return;

      switch (msg.type) {
        case 'offer':
          this.emit('offer', msg.sdp, msg.fromSessionId);
          break;
        case 'ice':
          if ('candidate' in msg) this.emit('ice', (msg as { candidate: string }).candidate);
          break;
        case 'incoming-connection':
          this.emit('incomingConnection', msg.sessionId);
          break;
        case 'mobile-disconnected':
          this.emit('mobileDisconnected');
          break;
      }
    });

    this.ws.on('close', (_code, reason) => {
      this.ws = null;
      this.stopHeartbeat();
      this.emit('disconnected', reason?.toString());
      if (this.shouldReconnect) this.scheduleReconnect();
    });

    this.ws.on('error', () => {});
  }

  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      this.send({ type: 'heartbeat' });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    const delay = Math.min(1000 * 2 ** this.reconnectAttempts, this.maxReconnectDelay);
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldReconnect && this.code) this.doConnect();
    }, delay);
  }

  send(msg: SignalingMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  sendAnswer(sdp: string, toSessionId: string): void {
    this.send({ type: 'answer', sdp, toSessionId });
  }

  sendICE(candidate: string, toSessionId: string): void {
    this.send({ type: 'ice', candidate, toSessionId });
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}
