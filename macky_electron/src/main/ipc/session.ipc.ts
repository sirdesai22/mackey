import { ipcMain } from 'electron';
import { IPC } from '../../../shared/ipc-channels';
import type { ConnectionStatus } from '../../../shared/types';
import type { WebRTCService } from '../services/webrtc/WebRTCService';
import type { SignalingClient } from '../services/signaling/SignalingClient';

export function registerSessionIPC(
  getStatus: () => ConnectionStatus,
  onStatusChange: (cb: (status: ConnectionStatus) => void) => () => void,
  webrtc: WebRTCService | null,
  signaling: SignalingClient | null
): void {
  ipcMain.handle(IPC.STATUS_GET, async () => getStatus());

  ipcMain.handle(IPC.STATUS_ON_CHANGE, (_, callbackId: string) => {
    const unsub = onStatusChange((status) => {
      // Renderer will use a different pattern - we expose via contextBridge a subscription
      // So we don't invoke renderer from here; instead the main process keeps state and
      // renderer polls or we use a different channel to push. See preload for how we expose onStatusChange.
    });
    return { unsubscribe: unsub };
  });

  // Disconnect is triggered from renderer; webrtc.disconnect() is called from the session manager when we wire things.
  // So we need the session manager to expose a "disconnect" action. That can be in a separate IPC or we add it here
  // and the session manager registers a handler that calls webrtc?.disconnect(). For that we need the main index to pass
  // a disconnect function. So we'll do that in index.ts - we register a custom handler that calls the session disconnect.
}
