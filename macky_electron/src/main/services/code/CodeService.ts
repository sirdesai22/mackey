import type { ElectronStoreInstance } from '../../store/ElectronStore';

export function getOrCreateHostCode(store: ElectronStoreInstance): string {
  const existing = store.get('hostCode', '');
  if (existing && /^\d{9}$/.test(existing)) {
    return existing;
  }
  const code = generateCode();
  store.set('hostCode', code);
  return code;
}

export function resetHostCode(store: ElectronStoreInstance): string {
  const code = generateCode();
  store.set('hostCode', code);
  return code;
}

export function formatCodeForDisplay(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3, 6)} ${code.slice(6, 9)}`;
}

function generateCode(): string {
  return Math.floor(100_000_000 + Math.random() * 900_000_000).toString();
}
