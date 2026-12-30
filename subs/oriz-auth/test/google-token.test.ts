import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  GOOGLE_CLOUD_PLATFORM_SCOPE,
  GOOGLE_TOKEN_URL,
  GoogleTokenError,
  GoogleTokenProvider,
  importPrivateKeyPem,
  parseServiceAccount,
  signJwtRS256,
} from '../src/worker/index.js';
import { decodePart, jsonResponse, makeKeys, serviceAccountJson, type TestKeys } from './keys.js';

let keys: TestKeys;
beforeAll(async () => {
  keys = await makeKeys();
});

function tokenFetch(token = 'access-1') {
  return vi.fn<typeof fetch>(async () => jsonResponse({ access_token: token, expires_in: 3600, token_type: 'Bearer' }));
}

describe('signJwtRS256', () => {
  it('produces an RS256 JWT that verifies with the public key', async () => {
    const key = await importPrivateKeyPem(keys.pem);
    const jwt = await signJwtRS256({ sub: 'x', n: 1 }, key, { kid: 'k1' });
    const [head, body, sig] = jwt.split('.') as [string, string, string];
    expect(decodePart(head)).toEqual({ kid: 'k1', alg: 'RS256', typ: 'JWT' });
    expect(decodePart(body)).toEqual({ sub: 'x', n: 1 });
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      keys.publicKey,
      Buffer.from(sig, 'base64url'),
      new TextEncoder().encode(`${head}.${body}`),
    );
    expect(ok).toBe(true);
    expect(jwt).not.toMatch(/[+/=]/);
  });

  it('accepts a PEM whose newlines are escaped', async () => {
    const escaped = keys.pem.replace(/\n/g, '\\n');
    await expect(importPrivateKeyPem(escaped)).resolves.toBeDefined();
  });
});

describe('parseServiceAccount', () => {
  it('reads the fields it needs', () => {
    const account = parseServiceAccount(serviceAccountJson(keys.pem));
    expect(account.projectId).toBe('demo-project');
    expect(account.clientEmail).toBe('sender@demo-project.iam.gserviceaccount.com');
    expect(account.privateKeyId).toBe('test-key-id');
  });

  it('rejects bad JSON without echoing the input', () => {
    expect(() => parseServiceAccount('{"private_key": "SECRET"')).toThrow('not valid JSON');
    try {
      parseServiceAccount('{"private_key":"SECRET"}');
    } catch (error) {
      expect(String(error)).not.toContain('SECRET');
    }
  });
});

describe('GoogleTokenProvider', () => {
  it('exchanges a signed JWT bearer assertion for an access token', async () => {
    const fetchMock = tokenFetch();
    const provider = new GoogleTokenProvider();
    const account = parseServiceAccount(serviceAccountJson(keys.pem));
    const now = 1_800_000_000_000;
    await expect(provider.getAccessToken(account, { fetch: fetchMock, now })).resolves.toBe('access-1');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(GOOGLE_TOKEN_URL);
    expect(init.method).toBe('POST');
    const form = new URLSearchParams(String(init.body));
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    const [head, body] = (form.get('assertion') ?? '').split('.') as [string, string];
    expect(decodePart(head)).toMatchObject({ alg: 'RS256', kid: 'test-key-id' });
    expect(decodePart(body)).toEqual({
      iss: account.clientEmail,
      scope: GOOGLE_CLOUD_PLATFORM_SCOPE,
      aud: GOOGLE_TOKEN_URL,
      iat: now / 1000,
      exp: now / 1000 + 3600,
    });
  });

  it('caches the token for about 55 minutes and dedupes parallel calls', async () => {
    const fetchMock = tokenFetch();
    const provider = new GoogleTokenProvider();
    const account = parseServiceAccount(serviceAccountJson(keys.pem));
    const t0 = 1_800_000_000_000;
    await Promise.all([
      provider.getAccessToken(account, { fetch: fetchMock, now: t0 }),
      provider.getAccessToken(account, { fetch: fetchMock, now: t0 }),
    ]);
    await provider.getAccessToken(account, { fetch: fetchMock, now: t0 + 54 * 60_000 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await provider.getAccessToken(account, { fetch: fetchMock, now: t0 + 56 * 60_000 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('throws GoogleTokenError with the status on a failed exchange', async () => {
    const provider = new GoogleTokenProvider();
    const account = parseServiceAccount(serviceAccountJson(keys.pem));
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ error: 'invalid_grant' }, 400));
    const error = await provider.getAccessToken(account, { fetch: fetchMock }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GoogleTokenError);
    expect((error as GoogleTokenError).status).toBe(400);
  });
});
