// Verifies Firebase Auth ID tokens (RS256) against Google's securetoken JWKS, with key caching.
import { base64UrlDecode, decodeJsonPart, utf8 } from './encoding.js';
import { RS256_ALGORITHM } from './jwt.js';

export const SECURETOKEN_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

/** Allowed clock skew for `iat` and `auth_time` in the future, in seconds. `exp` gets no leeway. */
const FUTURE_SKEW_SEC = 60;
const DEFAULT_JWKS_TTL_MS = 60 * 60_000;
const MAX_JWKS_TTL_MS = 24 * 60 * 60_000;
/** A token with an unknown `kid` forces a JWKS refetch at most this often. */
const FORCED_REFRESH_INTERVAL_MS = 60_000;

export type IdTokenErrorCode =
  | 'invalid-format'
  | 'invalid-algorithm'
  | 'wrong-issuer'
  | 'wrong-audience'
  | 'invalid-subject'
  | 'expired'
  | 'issued-in-future'
  | 'invalid-signature'
  | 'jwks-unavailable';

export class IdTokenError extends Error {
  readonly code: IdTokenErrorCode;
  constructor(code: IdTokenErrorCode, message: string = code) {
    super(message);
    this.name = 'IdTokenError';
    this.code = code;
  }
}

export interface VerifiedIdToken {
  uid: string;
  email?: string;
}

interface JwksCache {
  keys: Map<string, CryptoKey>;
  expiresAt: number;
  fetchedAt: number;
}

let jwksCache: JwksCache | null = null;
let jwksPending: Promise<JwksCache> | null = null;

/** Drops the cached Google signing keys (used by tests and after key rotation problems). */
export function clearIdTokenKeyCache(): void {
  jwksCache = null;
  jwksPending = null;
}

function maxAgeMs(cacheControl: string | null): number {
  const match = cacheControl?.match(/max-age=(\d+)/i);
  if (!match?.[1]) return DEFAULT_JWKS_TTL_MS;
  return Math.min(Number(match[1]) * 1000, MAX_JWKS_TTL_MS);
}

async function fetchJwks(fetchFn: typeof fetch, now: number): Promise<JwksCache> {
  let response: Response;
  try {
    response = await fetchFn(SECURETOKEN_JWKS_URL);
  } catch {
    throw new IdTokenError('jwks-unavailable', 'could not fetch Google signing keys');
  }
  if (!response.ok) throw new IdTokenError('jwks-unavailable', `Google signing keys returned ${response.status}`);
  const body = (await response.json()) as { keys?: unknown };
  if (!Array.isArray(body.keys)) throw new IdTokenError('jwks-unavailable', 'Google signing keys have no keys array');
  const keys = new Map<string, CryptoKey>();
  for (const jwk of body.keys as Array<Record<string, unknown>>) {
    if (jwk.kty !== 'RSA' || typeof jwk.kid !== 'string' || typeof jwk.n !== 'string' || typeof jwk.e !== 'string') {
      continue;
    }
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      RS256_ALGORITHM,
      false,
      ['verify'],
    );
    keys.set(jwk.kid, key);
  }
  return { keys, fetchedAt: now, expiresAt: now + maxAgeMs(response.headers.get('cache-control')) };
}

async function getJwks(fetchFn: typeof fetch, now: number, force: boolean): Promise<JwksCache> {
  if (jwksCache && !force && jwksCache.expiresAt > now) return jwksCache;
  if (jwksCache && force && now - jwksCache.fetchedAt < FORCED_REFRESH_INTERVAL_MS) return jwksCache;
  jwksPending ??= fetchJwks(fetchFn, now)
    .then((fresh) => {
      jwksCache = fresh;
      return fresh;
    })
    .finally(() => {
      jwksPending = null;
    });
  return jwksPending;
}

/**
 * Verifies a Firebase ID token and returns its uid (and email when present).
 * `opts.now` is the current time in milliseconds since the epoch (defaults to `Date.now()`).
 * Throws `IdTokenError` on any failure.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string,
  opts?: { fetch?: typeof fetch; now?: number },
): Promise<{ uid: string; email?: string }> {
  const now = opts?.now ?? Date.now();
  const fetchFn = opts?.fetch ?? fetch;
  const nowSec = Math.floor(now / 1000);

  if (typeof idToken !== 'string' || idToken.length > 8192) throw new IdTokenError('invalid-format');
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new IdTokenError('invalid-format');
  const [headPart, bodyPart, sigPart] = parts as [string, string, string];

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  let signature: Uint8Array<ArrayBuffer>;
  try {
    header = decodeJsonPart(headPart) as Record<string, unknown>;
    payload = decodeJsonPart(bodyPart) as Record<string, unknown>;
    signature = base64UrlDecode(sigPart);
  } catch {
    throw new IdTokenError('invalid-format');
  }
  if (typeof header !== 'object' || header === null || typeof payload !== 'object' || payload === null) {
    throw new IdTokenError('invalid-format');
  }

  if (header.alg !== 'RS256') throw new IdTokenError('invalid-algorithm');
  if (typeof header.kid !== 'string' || !header.kid) throw new IdTokenError('invalid-format', 'token has no kid');
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new IdTokenError('wrong-issuer');
  if (payload.aud !== projectId) throw new IdTokenError('wrong-audience');
  const { sub, exp, iat } = payload;
  if (typeof sub !== 'string' || sub.length === 0 || sub.length > 128) throw new IdTokenError('invalid-subject');
  if (typeof exp !== 'number' || exp <= nowSec) throw new IdTokenError('expired');
  if (typeof iat !== 'number' || iat > nowSec + FUTURE_SKEW_SEC) throw new IdTokenError('issued-in-future');
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + FUTURE_SKEW_SEC) {
    throw new IdTokenError('issued-in-future', 'auth_time is in the future');
  }

  let jwks = await getJwks(fetchFn, now, false);
  let key = jwks.keys.get(header.kid);
  if (!key) {
    jwks = await getJwks(fetchFn, now, true);
    key = jwks.keys.get(header.kid);
  }
  if (!key) throw new IdTokenError('invalid-signature', 'unknown signing key');

  const valid = await crypto.subtle.verify(RS256_ALGORITHM.name, key, signature, utf8(`${headPart}.${bodyPart}`));
  if (!valid) throw new IdTokenError('invalid-signature');

  return typeof payload.email === 'string' ? { uid: sub, email: payload.email } : { uid: sub };
}
