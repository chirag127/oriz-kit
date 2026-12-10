// Google OAuth access tokens from a service account key (JWT bearer grant), cached for about 55 minutes.
import { importPrivateKeyPem, signJwtRS256 } from './jwt.js';

export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_CLOUD_PLATFORM_SCOPE = 'https://www.googleapis.com/auth/cloud-platform';

/** Tokens are reused until this long before Google's expiry (Google issues 3600 s tokens, so about 55 min). */
const EXPIRY_MARGIN_MS = 5 * 60_000;

export interface ServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
  privateKeyId?: string;
}

export class GoogleTokenError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GoogleTokenError';
    this.status = status;
  }
}

/** Parses the service account JSON. Throws a plain Error that never contains key material. */
export function parseServiceAccount(json: string): ServiceAccount {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON');
  }
  if (typeof raw !== 'object' || raw === null) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not an object');
  const r = raw as Record<string, unknown>;
  const { project_id: projectId, client_email: clientEmail, private_key: privateKey, private_key_id: keyId } = r;
  if (typeof projectId !== 'string' || !projectId) throw new Error('service account is missing project_id');
  if (typeof clientEmail !== 'string' || !clientEmail) throw new Error('service account is missing client_email');
  if (typeof privateKey !== 'string' || !privateKey) throw new Error('service account is missing private_key');
  return {
    projectId,
    clientEmail,
    privateKey,
    ...(typeof keyId === 'string' && keyId ? { privateKeyId: keyId } : {}),
  };
}

export interface AccessTokenOptions {
  scope?: string;
  fetch?: typeof fetch;
  /** Current time in milliseconds since the epoch. */
  now?: number;
}

interface CachedToken {
  token: string;
  expiresAt: number;
}

/**
 * Caches signing keys and access tokens per service account and scope.
 * Keep one instance at module scope in a Worker so warm isolates skip the RS256 signing.
 */
export class GoogleTokenProvider {
  readonly #tokens = new Map<string, CachedToken>();
  readonly #pending = new Map<string, Promise<CachedToken>>();
  readonly #keys = new Map<string, Promise<CryptoKey>>();

  async getAccessToken(account: ServiceAccount, options: AccessTokenOptions = {}): Promise<string> {
    const scope = options.scope ?? GOOGLE_CLOUD_PLATFORM_SCOPE;
    const now = options.now ?? Date.now();
    const cacheKey = `${account.clientEmail} ${scope}`;
    const cached = this.#tokens.get(cacheKey);
    if (cached && cached.expiresAt > now) return cached.token;

    let pending = this.#pending.get(cacheKey);
    if (!pending) {
      pending = this.#fetchToken(account, scope, now, options.fetch ?? fetch).finally(() => {
        this.#pending.delete(cacheKey);
      });
      this.#pending.set(cacheKey, pending);
    }
    const fresh = await pending;
    this.#tokens.set(cacheKey, fresh);
    return fresh.token;
  }

  clear(): void {
    this.#tokens.clear();
    this.#pending.clear();
    this.#keys.clear();
  }

  #signingKey(account: ServiceAccount): Promise<CryptoKey> {
    let key = this.#keys.get(account.clientEmail);
    if (!key) {
      key = importPrivateKeyPem(account.privateKey);
      key.catch(() => this.#keys.delete(account.clientEmail));
      this.#keys.set(account.clientEmail, key);
    }
    return key;
  }

  async #fetchToken(account: ServiceAccount, scope: string, now: number, fetchFn: typeof fetch): Promise<CachedToken> {
    const iat = Math.floor(now / 1000);
    const assertion = await signJwtRS256(
      { iss: account.clientEmail, scope, aud: GOOGLE_TOKEN_URL, iat, exp: iat + 3600 },
      await this.#signingKey(account),
      account.privateKeyId ? { kid: account.privateKeyId } : {},
    );
    const response = await fetchFn(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    });
    if (!response.ok) throw new GoogleTokenError('token exchange failed', response.status);
    const data = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof data.access_token !== 'string' || !data.access_token) {
      throw new GoogleTokenError('token response has no access_token', 502);
    }
    const lifetimeSec = typeof data.expires_in === 'number' && data.expires_in > 0 ? data.expires_in : 3600;
    return { token: data.access_token, expiresAt: now + Math.min(lifetimeSec, 3600) * 1000 - EXPIRY_MARGIN_MS };
  }
}
