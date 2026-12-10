// AES-256-GCM encryption of a user's bot token with WebCrypto (works in Cloudflare Workers, browsers and Node).
// The key comes from a Worker secret (base64 of 32 random bytes). Each record gets a fresh 12-byte IV, and the
// caller binds the record to its owner (for example the Firebase uid) through the additional authenticated data.

import { TelegramError } from './errors.js';

const ALGORITHM = 'AES-GCM';
const KEY_BYTES = 32;
const IV_BYTES = 12;

/** What to store (for example in a D1 row). None of these fields is secret on its own. */
export interface EncryptedToken {
  /** Base64 ciphertext with the GCM tag appended. */
  ciphertext: string;
  /** Base64 12-byte IV. */
  iv: string;
  /** Which Worker secret encrypted this record, for key rotation. */
  keyVersion: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.trim().replace(/-/g, '+').replace(/_/g, '/');
  let binary: string;
  try {
    binary = atob(normalized);
  } catch {
    throw new TelegramError('invalid_input', 'Value is not valid base64.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Creates a new random key secret (base64, 32 bytes). Store it with `wrangler secret put TELEGRAM_TOKEN_KEY`. */
export function generateTokenKey(): string {
  return bytesToBase64(crypto.getRandomValues(new Uint8Array(KEY_BYTES)));
}

/** Imports the Worker secret as a non-extractable AES-GCM key. */
export async function importTokenKey(secret: string): Promise<CryptoKey> {
  const raw = base64ToBytes(secret);
  if (raw.byteLength !== KEY_BYTES) {
    throw new TelegramError('invalid_input', `The token key must be ${KEY_BYTES} bytes, base64 encoded.`);
  }
  return crypto.subtle.importKey('raw', raw, { name: ALGORITHM }, false, ['encrypt', 'decrypt']);
}

/** Encrypts a bot token. `owner` (for example the user's uid) is bound as additional data and must match on decrypt. */
export async function encryptToken(
  token: string,
  key: CryptoKey,
  owner: string,
  keyVersion = 1,
): Promise<EncryptedToken> {
  if (owner.length === 0) throw new TelegramError('invalid_input', 'An owner id is required.');
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encoder = new TextEncoder();
  const ciphertext = await crypto.subtle.encrypt(
    { name: ALGORITHM, iv, additionalData: encoder.encode(owner) },
    key,
    encoder.encode(token),
  );
  return { ciphertext: bytesToBase64(new Uint8Array(ciphertext)), iv: bytesToBase64(iv), keyVersion };
}

/** Decrypts a stored token. Fails with `decrypt_failed` for a wrong key, wrong owner or tampered record. */
export async function decryptToken(record: EncryptedToken, key: CryptoKey, owner: string): Promise<string> {
  const iv = base64ToBytes(record.iv);
  if (iv.byteLength !== IV_BYTES) throw new TelegramError('decrypt_failed', 'Could not decrypt the stored token.');
  try {
    const plain = await crypto.subtle.decrypt(
      { name: ALGORITHM, iv, additionalData: new TextEncoder().encode(owner) },
      key,
      base64ToBytes(record.ciphertext),
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw new TelegramError('decrypt_failed', 'Could not decrypt the stored token.');
  }
}
