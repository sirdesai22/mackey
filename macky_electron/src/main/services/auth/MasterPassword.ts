import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { randomBytes } from 'crypto';
import type { ElectronStoreInstance } from '../../store/ElectronStore';
import { PBKDF2_ITERATIONS, SALT_LENGTH } from '../../../shared/constants';

const HASH_KEY = 'masterPasswordHash';
const SALT_KEY = 'masterPasswordSalt';

export function setPassword(store: ElectronStoreInstance, plaintext: string): void {
  const salt = randomBytes(SALT_LENGTH);
  const hash = pbkdf2(sha256, plaintext, salt, { c: PBKDF2_ITERATIONS, dkLen: 32 });
  store.set(SALT_KEY, bytesToHex(salt));
  store.set(HASH_KEY, bytesToHex(hash));
}

export function verify(
  store: ElectronStoreInstance,
  incomingHashHex: string,
  incomingSaltHex: string
): boolean {
  const storedHash = store.get(HASH_KEY, '');
  const storedSalt = store.get(SALT_KEY, '');
  if (!storedHash || !storedSalt) return false;
  try {
    const expectedHash = hexToBytes(storedHash);
    const actualHash = hexToBytes(incomingHashHex);
    if (expectedHash.length !== actualHash.length) return false;
    let diff = 0;
    for (let i = 0; i < expectedHash.length; i++) {
      diff |= expectedHash[i] ^ actualHash[i];
    }
    return diff === 0 && storedSalt === incomingSaltHex;
  } catch {
    return false;
  }
}

/** Hash a plaintext password with the given salt (for comparison with stored hash). */
export function deriveHash(plaintext: string, saltHex: string): string {
  const salt = hexToBytes(saltHex);
  const hash = pbkdf2(sha256, plaintext, salt, { c: PBKDF2_ITERATIONS, dkLen: 32 });
  return bytesToHex(hash);
}

export function hasPassword(store: ElectronStoreInstance): boolean {
  return !!store.get(HASH_KEY, '');
}

export function clearPassword(store: ElectronStoreInstance): void {
  store.delete(HASH_KEY);
  store.delete(SALT_KEY);
}

export function getStoredSalt(store: ElectronStoreInstance): string {
  return store.get(SALT_KEY, '');
}
