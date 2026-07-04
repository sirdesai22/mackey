import { contextBridge, ipcRenderer } from 'electron';
import type { ElectronAPI } from '../shared/types';
import { IPC } from '../shared/ipc-channels';

const electronAPI: ElectronAPI = {
  onStatusChange: (callback) => {
    const handler = (_: unknown, status: Parameters<ElectronAPI['onStatusChange']>[0]) => callback(status);
    ipcRenderer.on('status-change', handler);
    return () => ipcRenderer.removeListener('status-change', handler);
  },
  getStatus: () => ipcRenderer.invoke(IPC.STATUS_GET),

  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  updateSettings: (partial) => ipcRenderer.invoke(IPC.SETTINGS_UPDATE, partial),
  setMasterPassword: (password) => ipcRenderer.invoke(IPC.SETTINGS_SET_MASTER_PASSWORD, password),
  hasMasterPassword: () => ipcRenderer.invoke(IPC.SETTINGS_HAS_MASTER_PASSWORD),
  testTURNServer: (config) => ipcRenderer.invoke(IPC.SETTINGS_TEST_TURN, config),

  getHostCode: () => ipcRenderer.invoke(IPC.HOST_GET_CODE),
  resetHostCode: () => ipcRenderer.invoke(IPC.HOST_RESET_CODE),
  isSetupComplete: () => ipcRenderer.invoke(IPC.HOST_IS_SETUP_COMPLETE),
  completeSetup: (payload) => ipcRenderer.invoke(IPC.HOST_COMPLETE_SETUP, payload),

  disconnect: () => ipcRenderer.invoke(IPC.SESSION_DISCONNECT),

  onNavigate: (callback: (path: string) => void) => {
    const handler = (_: unknown, p: string) => callback(p);
    ipcRenderer.on('navigate', handler);
    return () => ipcRenderer.removeListener('navigate', handler);
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
