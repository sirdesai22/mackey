import { EventEmitter } from 'events';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { RTCPeerConnection } = require('@roamhq/wrtc') as typeof import('@roamhq/wrtc');
import { getICEConfig } from './ICEConfig';
import { DataChannelBridge } from './DataChannelBridge';
import { PTYService } from '../pty/PTYService';
import type { PTYServiceOptions } from '../pty/PTYService';
import type { TURNServerConfig } from '../../../shared/types';
import type { ElectronStoreInstance } from '../../store/ElectronStore';
import * as MasterPassword from '../auth/MasterPassword';

export type WebRTCServiceEvents = {
  connectionState: (state: 'verifying' | 'connected' | 'closed') => void;
  bytesUpdate: (bytesIn: number, bytesOut: number) => void;
};

export class WebRTCService extends EventEmitter {
  private pc: RTCPeerConnection | null = null;
  private bridge: DataChannelBridge | null = null;
  private pty: PTYService | null = null;
  private store: ElectronStoreInstance;
  private ptyOptions: PTYServiceOptions;
  private turnConfig: TURNServerConfig | null;
  private remoteDeviceId: string | null = null;
  private remoteDeviceName: string | null = null;
  private remoteSessionId: string | null = null;

  constructor(
    store: ElectronStoreInstance,
    ptyOptions: PTYServiceOptions,
    turnConfig: TURNServerConfig | null
  ) {
    super();
    this.store = store;
    this.ptyOptions = ptyOptions;
    this.turnConfig = turnConfig;
  }

  async handleOffer(
    sdpOrDesc: string | RTCSessionDescriptionInit,
    fromDeviceId: string,
    fromDeviceName?: string,
    fromSessionId?: string
  ): Promise<string | null> {
    if (this.pc) {
      this.cleanup();
    }
    this.remoteDeviceId = fromDeviceId;
    this.remoteDeviceName = fromDeviceName || 'Unknown device';
    this.remoteSessionId = fromSessionId ?? fromDeviceId;
    this.emit('connectionState', 'verifying');

    const config = getICEConfig(this.turnConfig);
    this.pc = new RTCPeerConnection(config);

    const bridge = new DataChannelBridge();
    this.bridge = bridge;

    this.pc.onicecandidate = (ev: { candidate: RTCIceCandidate | null }) => {
      if (ev.candidate) {
        this.emit('ice', ev.candidate);
      }
    };

    this.pc.ondatachannel = (ev: { channel: RTCDataChannel }) => {
      const channel = ev.channel;
      if (channel.label !== 'terminal') return;
      channel.binaryType = 'arraybuffer';
      if (channel.readyState === 'open') {
        this.onDataChannelOpen(channel);
      } else {
        channel.onopen = () => this.onDataChannelOpen(channel);
      }
    };

    let sdpStr: string;
    if (typeof sdpOrDesc === 'string') {
      sdpStr = sdpOrDesc;
    } else {
      const obj = sdpOrDesc as RTCSessionDescriptionInit;
      sdpStr = typeof obj.sdp === 'string' ? obj.sdp : '';
    }
    if (!sdpStr || !sdpStr.includes('v=')) {
      throw new Error('Invalid SDP: missing or malformed');
    }
    const desc: RTCSessionDescriptionInit = { type: 'offer', sdp: sdpStr };

    await this.pc.setRemoteDescription(desc);
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    return answer.sdp;
  }

  private onDataChannelOpen(channel: RTCDataChannel): void {
    const salt = MasterPassword.getStoredSalt(this.store);
    const req = { type: 'request-master-password', salt };
    channel.send(JSON.stringify(req));
    console.log('[WebRTC] Sent request-master-password, salt length:', salt?.length ?? 0);

    const handleMessage = async (ev: MessageEvent) => {
      const data = ev.data;
      console.log('[WebRTC] DataChannel message received, type:', typeof data, data?.constructor?.name);
      let str: string;
      if (typeof data === 'string') {
        str = data;
      } else if (data instanceof ArrayBuffer) {
        str = new TextDecoder().decode(data);
      } else if (typeof Buffer !== 'undefined' && Buffer.isBuffer(data)) {
        str = data.toString('utf8');
      } else if (data instanceof Uint8Array) {
        str = new TextDecoder().decode(data);
      } else {
        console.log('[WebRTC] DataChannel message unhandled type:', typeof data, data?.constructor?.name);
        return;
      }
      try {
        const msg = JSON.parse(str);
        if (msg.type === 'master-password') {
            console.log('[WebRTC] Received master-password, verifying...');
            channel.onmessage = null;
            const { hash: incomingHash, salt: incomingSalt } = msg;
            const ok = MasterPassword.verify(this.store, incomingHash, incomingSalt);
            console.log('[WebRTC] Verify result:', ok);
            if (!ok) {
              channel.send(JSON.stringify({ type: 'auth-failed' }));
              channel.close();
              this.emit('connectionState', 'closed');
              this.cleanup();
              return;
            }
            this.startPTYAndBridge(channel);
          }
      } catch {
        // ignore
      }
    };

    channel.onmessage = handleMessage;
  }

  private startPTYAndBridge(channel: RTCDataChannel): void {
    channel.binaryType = 'arraybuffer'; // For PTY binary data
    const pty = new PTYService(this.ptyOptions);
    this.pty = pty;
    this.bridge!.attach(channel, pty);
    const cols = 80;
    const rows = 24;
    pty.spawn(cols, rows);
    this.bridge!.sendJSON({ type: 'pty-ready', cols, rows });

    const bytesInterval = setInterval(() => {
      if (this.bridge) {
        this.emit('bytesUpdate', this.bridge.getBytesIn(), this.bridge.getBytesOut());
      }
    }, 1000);
    channel.onclose = () => clearInterval(bytesInterval);

    this.emit('connectionState', 'connected');
  }

  addICECandidate(candidate: string | RTCIceCandidateInit): Promise<void> {
    if (!this.pc) return Promise.resolve();
    let init: RTCIceCandidateInit;
    if (typeof candidate === 'string') {
      try {
        const parsed = JSON.parse(candidate) as RTCIceCandidateInit;
        init = parsed?.candidate != null ? parsed : { candidate, sdpMid: null, sdpMLineIndex: 0 };
      } catch {
        init = { candidate, sdpMid: null, sdpMLineIndex: 0 };
      }
    } else {
      init = candidate;
    }
    return this.pc.addIceCandidate(init).catch(() => {});
  }

  getRemoteDevice(): { deviceId: string | null; deviceName: string | null } {
    return { deviceId: this.remoteDeviceId, deviceName: this.remoteDeviceName };
  }

  getRemoteSessionId(): string | null {
    return this.remoteSessionId;
  }

  getBytes(): { in: number; out: number } {
    if (!this.bridge) return { in: 0, out: 0 };
    return { in: this.bridge.getBytesIn(), out: this.bridge.getBytesOut() };
  }

  disconnect(): void {
    this.cleanup();
    this.emit('connectionState', 'closed');
  }

  private cleanup(): void {
    if (this.bridge) {
      this.bridge.detach();
      this.bridge = null;
    }
    if (this.pty) {
      this.pty.kill();
      this.pty = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    this.remoteDeviceId = null;
    this.remoteDeviceName = null;
    this.remoteSessionId = null;
  }

  on(event: 'ice', listener: (candidate: RTCIceCandidate) => void): this;
  on(event: 'connectionState', listener: (state: 'verifying' | 'connected' | 'closed') => void): this;
  on(event: 'bytesUpdate', listener: (bytesIn: number, bytesOut: number) => void): this;
  on(event: string, listener: (...args: unknown[]) => void): this {
    return super.on(event, listener);
  }
}
