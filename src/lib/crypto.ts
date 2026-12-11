const enc = new TextEncoder();
const dec = new TextDecoder();

export const PBKDF2_ITERATIONS = 210_000;

export interface CipherEnvelope {
  v: 1;
  iv: string;
  ct: string;
}

export interface WrappedKey {
  v: 1;
  salt: string;
  iv: string;
  ct: string;
  iterations: number;
}

export function bytesToB64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function b64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function randomToken(bytes = 32): string {
  return bytesToB64(randomBytes(bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createMasterKeyRaw(): Promise<string> {
  return bytesToB64(randomBytes(32));
}

export async function importMasterKey(rawB64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', b64ToBytes(rawB64) as unknown as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptText(key: CryptoKey, text: string): Promise<CipherEnvelope> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as unknown as BufferSource }, key, enc.encode(text));
  return { v: 1, iv: bytesToB64(iv), ct: bytesToB64(new Uint8Array(ct)) };
}

export async function decryptText(key: CryptoKey, envelope: CipherEnvelope): Promise<string> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBytes(envelope.iv) as unknown as BufferSource },
    key,
    b64ToBytes(envelope.ct) as unknown as BufferSource
  );
  return dec.decode(plain);
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<CipherEnvelope> {
  return encryptText(key, JSON.stringify(value));
}

export async function decryptJson<T>(key: CryptoKey, envelope: CipherEnvelope): Promise<T> {
  return JSON.parse(await decryptText(key, envelope)) as T;
}

export async function deriveKeyFromPassphrase(passphrase: string, saltB64: string, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: b64ToBytes(saltB64) as unknown as BufferSource, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function deriveBitsFromPassphrase(passphrase: string, saltB64: string, iterations = PBKDF2_ITERATIONS): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: b64ToBytes(saltB64) as unknown as BufferSource, iterations, hash: 'SHA-256' },
    base,
    256
  );
  return new Uint8Array(bits);
}

export async function wrapMasterKey(rawB64: string, pin: string): Promise<WrappedKey> {
  const salt = bytesToB64(randomBytes(16));
  const key = await deriveKeyFromPassphrase(pin, salt);
  const envelope = await encryptText(key, rawB64);
  return { v: 1, salt, iv: envelope.iv, ct: envelope.ct, iterations: PBKDF2_ITERATIONS };
}

export async function unwrapMasterKey(wrapped: WrappedKey, pin: string): Promise<string> {
  const key = await deriveKeyFromPassphrase(pin, wrapped.salt, wrapped.iterations);
  return decryptText(key, { v: 1, iv: wrapped.iv, ct: wrapped.ct });
}

export interface BackupEnvelope {
  app: string;
  format: 'kanakku-backup';
  version: 1;
  createdAt: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ct: string;
}

export async function encryptBackup(payload: unknown, passphrase: string, appName: string): Promise<BackupEnvelope> {
  if (passphrase.length < 8) throw new Error('passphrase_too_short');
  const salt = bytesToB64(randomBytes(16));
  const key = await deriveKeyFromPassphrase(passphrase, salt);
  const envelope = await encryptText(key, JSON.stringify(payload));
  return {
    app: appName,
    format: 'kanakku-backup',
    version: 1,
    createdAt: new Date().toISOString(),
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt,
    iv: envelope.iv,
    ct: envelope.ct
  };
}

export async function decryptBackup<T>(envelope: BackupEnvelope, passphrase: string): Promise<T> {
  if (envelope.format !== 'kanakku-backup' || envelope.version !== 1) throw new Error('unsupported_backup');
  const key = await deriveKeyFromPassphrase(passphrase, envelope.salt, envelope.iterations);
  const text = await decryptText(key, { v: 1, iv: envelope.iv, ct: envelope.ct });
  return JSON.parse(text) as T;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Derive the shared sync key. The server never receives this passphrase. */
export async function deriveSyncKey(passphrase: string, shopId: string): Promise<CryptoKey> {
  const saltMaterial = await sha256Hex(`kanakku-sync:${shopId}`);
  return deriveKeyFromPassphrase(passphrase, bytesToB64(enc.encode(saltMaterial).slice(0, 16)), 210_000);
}
