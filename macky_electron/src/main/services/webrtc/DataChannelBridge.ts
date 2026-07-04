import { EventEmitter } from 'events';
import type { PTYService } from '../pty/PTYService';

export type DataChannelMessage =
  | { type: 'request-master-password' }
  | { type: 'auth-failed' }
  | { type: 'pty-ready'; cols: number; rows: number }
  | { type: 'resize'; cols: number; rows: number }
  | { type: 'terminal-data'; data: string };

export class DataChannelBridge extends EventEmitter {
  private channel: RTCDataChannel | null = null;
  private pty: PTYService | null = null;
  private bytesIn = 0;
  private bytesOut = 0;

  getBytesIn(): number {
    return this.bytesIn;
  }
  getBytesOut(): number {
    return this.bytesOut;
  }

  attach(channel: RTCDataChannel, pty: PTYService): void {
    this.channel = channel;
    this.pty = pty;

    this.channel.onmessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (data instanceof ArrayBuffer) {
        this.bytesIn += data.byteLength;
        const str = new TextDecoder().decode(data);
        this.pty?.write(str);
      } else if (typeof data === 'string') {
        try {
          const msg = JSON.parse(data);
          if (msg?.type === 'resize' && typeof msg.cols === 'number' && typeof msg.rows === 'number') {
            this.pty?.resize(msg.cols, msg.rows);
          }
        } catch {
          // ignore non-JSON or other JSON
        }
      }
    };

    this.pty.on('data', (chunk: string) => {
      if (this.channel?.readyState === 'open') {
        const buf = new TextEncoder().encode(chunk);
        this.channel.send(buf);
        this.bytesOut += buf.byteLength;
      }
    });
  }

  sendJSON(obj: DataChannelMessage): void {
    if (this.channel?.readyState === 'open') {
      this.channel.send(JSON.stringify(obj));
    }
  }

  sendTerminalData(data: string): void {
    this.sendJSON({ type: 'terminal-data', data });
  }

  detach(): void {
    this.channel = null;
    this.pty = null;
  }

  getChannel(): RTCDataChannel | null {
    return this.channel;
  }
}
