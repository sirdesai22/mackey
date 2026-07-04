import { v4 as uuidv4 } from 'uuid';
import type { ElectronStoreInstance } from '../../store/ElectronStore';

const KEY = 'deviceId';

export function getOrCreateDeviceID(store: ElectronStoreInstance): string {
  let id = store.get(KEY, '');
  if (!id) {
    id = uuidv4();
    store.set(KEY, id);
  }
  return id;
}

export function getDeviceID(store: ElectronStoreInstance): string {
  return store.get(KEY, '') || '';
}
