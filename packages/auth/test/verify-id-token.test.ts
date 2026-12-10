import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearIdTokenKeyCache,
  importPrivateKeyPem,
  SECURETOKEN_JWKS_URL,
  signJwtRS256,
  verifyFirebaseIdToken,
} from '../src/worker/index.js';
import { jsonResponse, makeKeys, type TestKeys } from './keys.js';

const PROJECT = 'demo-project';
const NOW = 1_800_000_000_000;
const NOW_SEC = NOW / 1000;

let good: TestKeys;
let other: TestKeys;
let goodKey: CryptoKey;
let otherKey: CryptoKey;

beforeAll(async () => {
  [good, other] = await Promise.all([makeKeys(), makeKeys()]);
  [goodKey, otherKey] = await Promise.all([importPrivateKeyPem(good.pem), importPrivateKeyPem(other.pem)]);
});

beforeEach(() => clearIdTokenKeyCache());

function jwksFetch() {
  return vi.fn<typeof fetch>(async () =>
    jsonResponse({ keys: [{ ...good.jwk, kid: 'k1', alg: 'RS256', use: 'sig' }] }, 200, {
      'cache-control': 'public, max-age=20000',
    }),
  );
}

function claims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    iss: `https://securetoken.google.com/${PROJECT}`,
    aud: PROJECT,
    sub: 'user-123',
    user_id: 'user-123',
    email: 'person@example.com',
    auth_time: NOW_SEC - 100,
    iat: NOW_SEC - 100,
    exp: NOW_SEC + 3000,
    ...overrides,
  };
}

async function token(overrides: Record<string, unknown> = {}, key = goodKey, kid = 'k1'): Promise<string> {
  return signJwtRS256(claims(overrides), key, { kid });
}

describe('verifyFirebaseIdToken', () => {
  it('accepts a valid token and returns uid and email', async () => {
    const fetchMock = jwksFetch();
    await expect(verifyFirebaseIdToken(await token(), PROJECT, { fetch: fetchMock, now: NOW })).resolves.toEqual({
      uid: 'user-123',
      email: 'person@example.com',
    });
    expect(fetchMock).toHaveBeenCalledWith(SECURETOKEN_JWKS_URL);
  });

  it('omits email when the token has none', async () => {
    const result = await verifyFirebaseIdToken(await token({ email: undefined }), PROJECT, {
      fetch: jwksFetch(),
      now: NOW,
    });
    expect(result).toEqual({ uid: 'user-123' });
  });

  it('caches the signing keys', async () => {
    const fetchMock = jwksFetch();
    const t = await token();
    await verifyFirebaseIdToken(t, PROJECT, { fetch: fetchMock, now: NOW });
    await verifyFirebaseIdToken(t, PROJECT, { fetch: fetchMock, now: NOW + 60_000 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refetches the keys once for an unknown kid', async () => {
    const fetchMock = jwksFetch();
    await verifyFirebaseIdToken(await token(), PROJECT, { fetch: fetchMock, now: NOW });
    const unknown = await token({}, goodKey, 'k2');
    await expect(
      verifyFirebaseIdToken(unknown, PROJECT, { fetch: fetchMock, now: NOW + 2 * 60_000 }),
    ).rejects.toMatchObject({ code: 'invalid-signature' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects the wrong audience', async () => {
    await expect(
      verifyFirebaseIdToken(await token({ aud: 'other-project' }), PROJECT, { fetch: jwksFetch(), now: NOW }),
    ).rejects.toMatchObject({ code: 'wrong-audience' });
  });

  it('rejects the wrong issuer', async () => {
    await expect(
      verifyFirebaseIdToken(await token({ iss: 'https://securetoken.google.com/other' }), PROJECT, {
        fetch: jwksFetch(),
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'wrong-issuer' });
  });

  it('rejects an expired token', async () => {
    await expect(
      verifyFirebaseIdToken(await token({ exp: NOW_SEC - 1 }), PROJECT, { fetch: jwksFetch(), now: NOW }),
    ).rejects.toMatchObject({ code: 'expired' });
  });

  it('rejects a token issued in the future', async () => {
    await expect(
      verifyFirebaseIdToken(await token({ iat: NOW_SEC + 600 }), PROJECT, { fetch: jwksFetch(), now: NOW }),
    ).rejects.toMatchObject({ code: 'issued-in-future' });
  });

  it('rejects an empty subject', async () => {
    await expect(
      verifyFirebaseIdToken(await token({ sub: '' }), PROJECT, { fetch: jwksFetch(), now: NOW }),
    ).rejects.toMatchObject({ code: 'invalid-subject' });
  });

  it('rejects a token signed with another key', async () => {
    await expect(
      verifyFirebaseIdToken(await token({}, otherKey), PROJECT, { fetch: jwksFetch(), now: NOW }),
    ).rejects.toMatchObject({ code: 'invalid-signature' });
  });

  it('rejects a tampered payload', async () => {
    const [head, , sig] = (await token()).split('.');
    const forged = Buffer.from(JSON.stringify(claims({ sub: 'admin' }))).toString('base64url');
    await expect(
      verifyFirebaseIdToken(`${head}.${forged}.${sig}`, PROJECT, { fetch: jwksFetch(), now: NOW }),
    ).rejects.toMatchObject({ code: 'invalid-signature' });
  });

  it('rejects alg none and malformed tokens', async () => {
    const none = `${Buffer.from(JSON.stringify({ alg: 'none', kid: 'k1' })).toString('base64url')}.${Buffer.from(
      JSON.stringify(claims()),
    ).toString('base64url')}.`;
    await expect(verifyFirebaseIdToken(none, PROJECT, { fetch: jwksFetch(), now: NOW })).rejects.toMatchObject({
      code: 'invalid-algorithm',
    });
    await expect(verifyFirebaseIdToken('a.b', PROJECT, { fetch: jwksFetch(), now: NOW })).rejects.toMatchObject({
      code: 'invalid-format',
    });
  });

  it('reports jwks-unavailable when Google cannot be reached', async () => {
    const down = vi.fn<typeof fetch>(async () => new Response('down', { status: 503 }));
    await expect(verifyFirebaseIdToken(await token(), PROJECT, { fetch: down, now: NOW })).rejects.toMatchObject({
      code: 'jwks-unavailable',
    });
  });
});
