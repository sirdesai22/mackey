import { create } from 'zustand';
import type { ConnectionStatus, AppSettings } from '../../shared/types';

interface AppStore {
  setupComplete: boolean;
  isLoading: boolean;
  hostCode: string;
  checkSetup: () => Promise<void>;
}

export const useAppStore = create<AppStore>((set) => ({
  setupComplete: false,
  isLoading: true,
  hostCode: '',
  checkSetup: async () => {
    try {
      const [isSetup, code] = await Promise.all([
        window.electronAPI.isSetupComplete(),
        window.electronAPI.getHostCode(),
      ]);
      set({ setupComplete: isSetup, hostCode: code, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },
}));

interface ConnectionStore {
  status: ConnectionStatus;
  setStatus: (s: ConnectionStatus) => void;
}

export const useConnectionStore = create<ConnectionStore>((set) => ({
  status: {
    state: 'idle',
    deviceName: null,
    deviceId: null,
    connectedAt: null,
    bytesIn: 0,
    bytesOut: 0,
  },
  setStatus: (status) => set({ status }),
}));

interface SettingsStore {
  settings: AppSettings | null;
  load: () => Promise<void>;
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  settings: null,
  load: async () => {
    const settings = await window.electronAPI.getSettings();
    set({ settings });
  },
}));
