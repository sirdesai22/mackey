import { ipcMain } from 'electron';
import { IPC } from '../../shared/ipc-channels';
import type { ElectronStoreInstance } from '../store/ElectronStore';
import type { WebRTCService } from '../services/webrtc/WebRTCService';
import type { AppSettings, ConnectionStatus } from '../../shared/types';
import * as MasterPassword from '../services/auth/MasterPassword';
import * as CodeService from '../services/code/CodeService';

export interface IPCRegistryDeps {
  store: ElectronStoreInstance;
  webrtc: WebRTCService | null;
  getConnectionStatus: () => ConnectionStatus;
  onDisconnect: () => void;
}

export function registerAllIPC(deps: IPCRegistryDeps): void {
  const { store, getConnectionStatus, onDisconnect } = deps;

  ipcMain.handle(IPC.STATUS_GET, async () => getConnectionStatus());

  ipcMain.handle(IPC.HOST_GET_CODE, async () => CodeService.getOrCreateHostCode(store));

  ipcMain.handle(IPC.HOST_RESET_CODE, async () => CodeService.resetHostCode(store));

  ipcMain.handle(IPC.HOST_IS_SETUP_COMPLETE, async () => store.get('setupComplete', false));

  ipcMain.handle(
    IPC.HOST_COMPLETE_SETUP,
    async (_, payload: { masterPassword: string; launchAtLogin: boolean }) => {
      try {
        MasterPassword.setPassword(store, payload.masterPassword);
        store.set('setupComplete', true);
        store.set('settings.launchAtLogin', payload.launchAtLogin);
        return { success: true };
      } catch {
        return { success: false };
      }
    }
  );

  ipcMain.handle(IPC.SETTINGS_GET, async () => store.get('settings', {}));

  ipcMain.handle(IPC.SETTINGS_UPDATE, async (_, partial: Partial<AppSettings>) => {
    const current = store.get('settings', {});
    store.set('settings', { ...current, ...partial });
  });

  ipcMain.handle(IPC.SETTINGS_SET_MASTER_PASSWORD, async (_, password: string) => {
    try {
      MasterPassword.setPassword(store, password);
      return { success: true };
    } catch {
      return { success: false };
    }
  });

  ipcMain.handle(IPC.SETTINGS_HAS_MASTER_PASSWORD, async () => MasterPassword.hasPassword(store));

  ipcMain.handle(IPC.SETTINGS_TEST_TURN, async (_, config: { url: string; username: string; credential: string }) => {
    const start = Date.now();
    try {
      const RTCPeerConnection = require('@roamhq/wrtc').RTCPeerConnection;
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: config.url, username: config.username, credential: config.credential }],
      });
      await new Promise<void>((resolve, reject) => {
        pc.onicecandidate = (e: { candidate: unknown }) => {
          if (e.candidate) {
            pc.close();
            resolve();
          }
        };
        pc.createDataChannel('test');
        pc.createOffer().then((offer: RTCSessionDescriptionInit) => pc.setLocalDescription(offer)).catch(reject);
        setTimeout(() => reject(new Error('Timeout')), 10000);
      });
      pc.close();
      return { success: true, latencyMs: Date.now() - start };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  });

  ipcMain.handle(IPC.SESSION_DISCONNECT, () => onDisconnect());
}
