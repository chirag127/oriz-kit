// RS256 JWT signing with WebCrypto (no Node APIs, works on workerd).
import { base64Decode, base64UrlEncode, utf8 } from './encoding.js';

export const RS256_ALGORITHM = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const;

/** Imports a PKCS#8 PEM private key (the `private_key` field of a service account JSON). */
export async function importPrivateKeyPem(pem: string): Promise<CryptoKey> {
  // Accept keys whose newlines were stored escaped ("\\n") as well as real newlines.
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '');
  if (!body) throw new Error('empty private key');
  return crypto.subtle.importKey('pkcs8', base64Decode(body), RS256_ALGORITHM, false, ['sign']);
}

/** Signs a JWT with RS256. The header always gets `alg: RS256` and `typ: JWT`. */
export async function signJwtRS256(
  payload: Record<string, unknown>,
  key: CryptoKey,
  header: Record<string, unknown> = {},
): Promise<string> {
  const head = base64UrlEncode(JSON.stringify({ ...header, alg: 'RS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const input = `${head}.${body}`;
  const signature = await crypto.subtle.sign(RS256_ALGORITHM.name, key, utf8(input));
  return `${input}.${base64UrlEncode(new Uint8Array(signature))}`;
}
