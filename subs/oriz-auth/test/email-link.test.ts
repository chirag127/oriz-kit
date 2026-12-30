import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createEmailLinkHandler,
  type EmailLinkEnv,
  GOOGLE_TOKEN_URL,
  GoogleTokenProvider,
  MemoryRateLimiter,
  RESEND_EMAILS_URL,
  TURNSTILE_VERIFY_URL,
} from '../src/worker/index.js';
import { jsonResponse, makeKeys, serviceAccountJson } from './keys.js';

const ORIGIN = 'https://app.example';
const OOB_LINK = 'https://demo-project.firebaseapp.com/__/auth/action?mode=signIn&oobCode=CODE123&apiKey=k';
const EMAIL = 'Person@Example.com';
const SEND_OOB_URL = 'https://identitytoolkit.googleapis.com/v1/projects/demo-project/accounts:sendOobCode';

let env: EmailLinkEnv;
beforeAll(async () => {
  const keys = await makeKeys();
  env = {
    ALLOWED_ORIGINS: `${ORIGIN}, http://localhost:3000`,
    TURNSTILE_SECRET: 'turnstile-secret',
    FIREBASE_SERVICE_ACCOUNT_JSON: serviceAccountJson(keys.pem),
    RESEND_API_KEY: 're_test_key',
    EMAIL_FROM: 'Example <sign-in@mail.example>',
    APP_NAME: 'Example',
  };
});

afterEach(() => vi.restoreAllMocks());

interface Routes {
  turnstile?: () => Response;
  sendOob?: () => Response;
  resend?: () => Response;
}

function routedFetch(routes: Routes = {}) {
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url === GOOGLE_TOKEN_URL) return jsonResponse({ access_token: 'google-access', expires_in: 3600 });
    if (url === TURNSTILE_VERIFY_URL) return routes.turnstile?.() ?? jsonResponse({ success: true });
    if (url === SEND_OOB_URL) return routes.sendOob?.() ?? jsonResponse({ kind: 'x', email: EMAIL, oobLink: OOB_LINK });
    if (url === RESEND_EMAILS_URL) return routes.resend?.() ?? jsonResponse({ id: 'email-1' });
    throw new Error(`unexpected fetch ${url}`);
  });
}

function setup(routes: Routes = {}, limits: { ip?: number; email?: number } = {}) {
  const fetchMock = routedFetch(routes);
  const handler = createEmailLinkHandler(env, {
    fetch: fetchMock,
    tokenProvider: new GoogleTokenProvider(),
    ipLimiter: new MemoryRateLimiter(limits.ip ?? 100, 60),
    emailLimiter: new MemoryRateLimiter(limits.email ?? 100, 60),
  });
  return { fetchMock, handler };
}

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://oriz-auth.example.workers.dev/auth/email-link', {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.5', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const goodBody = { email: EMAIL, turnstileToken: 'turnstile-token', continueUrl: `${ORIGIN}/account?x=1` };

function callTo(fetchMock: ReturnType<typeof routedFetch>, url: string): RequestInit | undefined {
  return fetchMock.mock.calls.find(([input]) => String(input) === url)?.[1];
}

describe('createEmailLinkHandler', () => {
  it('sends the link and returns 202 with CORS headers', async () => {
    const { handler } = setup();
    const response = await handler(post(goodBody));
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(response.headers.get('vary')).toBe('Origin');
  });

  it('verifies Turnstile with the secret, token and client IP', async () => {
    const { fetchMock, handler } = setup();
    await handler(post(goodBody));
    const form = new URLSearchParams(String(callTo(fetchMock, TURNSTILE_VERIFY_URL)?.body));
    expect(form.get('secret')).toBe('turnstile-secret');
    expect(form.get('response')).toBe('turnstile-token');
    expect(form.get('remoteip')).toBe('203.0.113.5');
  });

  it('calls sendOobCode with EMAIL_SIGNIN and returnOobLink', async () => {
    const { fetchMock, handler } = setup();
    await handler(post(goodBody));
    const init = callTo(fetchMock, SEND_OOB_URL);
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer google-access');
    expect(JSON.parse(String(init?.body))).toEqual({
      requestType: 'EMAIL_SIGNIN',
      email: EMAIL,
      continueUrl: `${ORIGIN}/account?x=1`,
      canHandleCodeInApp: true,
      returnOobLink: true,
    });
  });

  it('emails the returned link through Resend', async () => {
    const { fetchMock, handler } = setup();
    await handler(post(goodBody));
    const init = callTo(fetchMock, RESEND_EMAILS_URL);
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer re_test_key');
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body.from).toBe('Example <sign-in@mail.example>');
    expect(body.to).toEqual([EMAIL]);
    expect(body.subject).toBe('Your sign-in link for Example');
    expect(body.text).toContain(OOB_LINK);
    expect(body.html).toContain(OOB_LINK.replace(/&/g, '&#38;'));
  });

  it('reuses the Google access token across requests', async () => {
    const { fetchMock, handler } = setup();
    await handler(post(goodBody));
    await handler(post(goodBody));
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === GOOGLE_TOKEN_URL)).toHaveLength(1);
  });

  it('returns 403 when Turnstile fails and sends nothing', async () => {
    const { fetchMock, handler } = setup({ turnstile: () => jsonResponse({ success: false }) });
    const response = await handler(post(goodBody));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'captcha-failed' });
    expect(callTo(fetchMock, SEND_OOB_URL)).toBeUndefined();
    expect(callTo(fetchMock, RESEND_EMAILS_URL)).toBeUndefined();
  });

  it('returns 429 per IP', async () => {
    const { handler } = setup({}, { ip: 1 });
    expect((await handler(post(goodBody))).status).toBe(202);
    const limited = await handler(post({ ...goodBody, email: 'other@example.com' }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('60');
    expect(await limited.json()).toEqual({ error: 'rate-limited' });
  });

  it('returns 429 per email, ignoring case, from different IPs', async () => {
    const { handler } = setup({}, { email: 1 });
    expect((await handler(post(goodBody))).status).toBe(202);
    const limited = await handler(
      post({ ...goodBody, email: 'person@example.com' }, { 'cf-connecting-ip': '198.51.100.9' }),
    );
    expect(limited.status).toBe(429);
  });

  it('returns 400 for a bad email and calls nothing', async () => {
    const { fetchMock, handler } = setup();
    for (const email of ['not-an-email', 'a@b', '', 42, `${'x'.repeat(250)}@example.com`]) {
      const response = await handler(post({ ...goodBody, email }));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'invalid-email' });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 400 for bad JSON, a missing token, or a continueUrl on another origin', async () => {
    const { fetchMock, handler } = setup();
    expect((await handler(post('{nope'))).status).toBe(400);
    expect((await handler(post([1, 2]))).status).toBe(400);
    expect((await handler(post({ ...goodBody, turnstileToken: '' }))).status).toBe(400);
    const evilContinue = await handler(post({ ...goodBody, continueUrl: 'https://evil.example/x' }));
    expect(evilContinue.status).toBe(400);
    expect(await evilContinue.json()).toEqual({ error: 'invalid-continue-url' });
    expect((await handler(post({ ...goodBody, continueUrl: 'javascript:alert(1)' }))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects other origins without CORS headers', async () => {
    const { fetchMock, handler } = setup();
    const response = await handler(post(goodBody, { origin: 'https://evil.example' }));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'bad-origin' });
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    const noOrigin = new Request('https://w.example/auth/email-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(goodBody),
    });
    expect((await handler(noOrigin)).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers the CORS preflight for allowed origins', async () => {
    const { handler } = setup();
    const response = await handler(
      new Request('https://w.example/auth/email-link', { method: 'OPTIONS', headers: { origin: ORIGIN } }),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-methods')).toBe('POST, OPTIONS');
    expect(response.headers.get('access-control-allow-headers')).toBe('content-type');
  });

  it('rejects other methods, content types and large bodies', async () => {
    const { handler } = setup();
    const get = new Request('https://w.example/auth/email-link', { method: 'GET', headers: { origin: ORIGIN } });
    expect((await handler(get)).status).toBe(405);
    expect((await handler(post(goodBody, { 'content-type': 'text/plain' }))).status).toBe(415);
    expect((await handler(post({ ...goodBody, pad: 'x'.repeat(5000) }))).status).toBe(413);
  });

  it.each([undefined, '1'])('cancels oversized streams without consuming the rest (Content-Length: %s)', async (contentLength) => {
    const { fetchMock, handler } = setup();
    let chunksRead = 0;
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          chunksRead += 1;
          controller.enqueue(new Uint8Array(chunksRead === 1 ? 4096 : 1));
          if (chunksRead === 4) controller.close();
        },
        cancel,
      },
      { highWaterMark: 0 },
    );
    const headers: Record<string, string> = { origin: ORIGIN, 'content-type': 'application/json' };
    if (contentLength !== undefined) headers['content-length'] = contentLength;
    const request = new Request('https://w.example/auth/email-link', {
      method: 'POST',
      headers,
      body: stream,
      ...{ duplex: 'half' },
    });
    const response = await handler(request);
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'payload-too-large' });
    expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(chunksRead).toBe(2);
    expect(cancel).toHaveBeenCalledOnce();
    expect(stream.locked).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts exactly 4096 bytes and rejects one byte more', async () => {
    const { fetchMock, handler } = setup();
    const json = JSON.stringify(goodBody);
    const body = json + ' '.repeat(4096 - new TextEncoder().encode(json).byteLength);
    expect((await handler(post(body))).status).toBe(202);
    fetchMock.mockClear();
    const response = await handler(post(body + ' '));
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'payload-too-large' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('limits UTF-8 bytes rather than characters', async () => {
    const { fetchMock, handler } = setup();
    const body = JSON.stringify({ ...goodBody, pad: 'é'.repeat(2048) });
    expect(body.length).toBeLessThan(4096);
    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(4096);
    const response = await handler(post(body));
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'payload-too-large' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps a Firebase quota error to 503 busy', async () => {
    const { handler } = setup({
      sendOob: () => jsonResponse({ error: { code: 400, message: 'QUOTA_EXCEEDED : Exceeded quota.' } }, 400),
    });
    const response = await handler(post(goodBody));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'busy' });
  });

  it('never logs the email, link or keys', async () => {
    const logged: unknown[] = [];
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        logged.push(...args);
      });
    }
    const { handler } = setup({ resend: () => jsonResponse({ message: 'boom' }, 500) });
    const response = await handler(post(goodBody));
    expect(response.status).toBe(502);
    expect(logged.length).toBeGreaterThan(0);
    const text = JSON.stringify(logged).toLowerCase();
    for (const secret of [EMAIL.toLowerCase(), 'code123', 're_test_key', 'google-access', 'private key']) {
      expect(text).not.toContain(secret);
    }
  });

  it('returns 500 when secrets are missing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const handler = createEmailLinkHandler({ ...env, RESEND_API_KEY: '' }, { fetch: routedFetch() });
    const response = await handler(post(goodBody));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'server-misconfigured' });
  });
});

describe('MemoryRateLimiter', () => {
  it('resets after the period', async () => {
    let now = 0;
    const limiter = new MemoryRateLimiter(1, 60, () => now);
    expect((await limiter.limit({ key: 'a' })).success).toBe(true);
    expect((await limiter.limit({ key: 'a' })).success).toBe(false);
    expect((await limiter.limit({ key: 'b' })).success).toBe(true);
    now = 60_001;
    expect((await limiter.limit({ key: 'a' })).success).toBe(true);
  });
});
