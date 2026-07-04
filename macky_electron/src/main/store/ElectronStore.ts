import Store from 'electron-store';
import type { AppSettings } from '../../shared/types';

export interface StoreSchema {
  hostCode: string;
  masterPasswordHash: string;
  masterPasswordSalt: string;
  deviceId: string;
  setupComplete: boolean;
  settings: AppSettings;
}

const defaultSettings: AppSettings = {
  shell: 'auto',
  launchAtLogin: true,
  turnServer: null,
  theme: 'dark',
};

export function createElectronStore(encryptionKey: string): Store<StoreSchema> {
  return new Store<StoreSchema>({
    encryptionKey: encryptionKey || undefined,
    defaults: {
      hostCode: '',
      masterPasswordHash: '',
      masterPasswordSalt: '',
      deviceId: '',
      setupComplete: false,
      settings: defaultSettings,
    },
  });
}

export type ElectronStoreInstance = Store<StoreSchema>;
