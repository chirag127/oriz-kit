// POST /auth/email-link: Turnstile check, rate limits, Firebase sendOobCode (returnOobLink), then Resend.
// The response never says whether the email has an account, and nothing here logs the email, link or keys.
import { sha256Hex } from './encoding.js';
import { GoogleTokenProvider, parseServiceAccount, type ServiceAccount } from './google-token.js';
import { fallbackEmailLimiter, fallbackIpLimiter, type RateLimitBinding } from './rate-limit.js';

export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const RESEND_EMAILS_URL = 'https://api.resend.com/emails';
export const identityToolkitSendOobCodeUrl = (projectId: string): string =>
  `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/accounts:sendOobCode`;

const MAX_BODY_BYTES = 4096;
const MAX_EMAIL_LENGTH = 254;
const MAX_TOKEN_LENGTH = 2048;
const MAX_URL_LENGTH = 2048;
const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

export interface EmailLinkEnv {
  /** Comma-separated exact origins, for example `https://oriz.in,http://localhost:3000`. */
  ALLOWED_ORIGINS: string;
  TURNSTILE_SECRET: string;
  /** The whole service account key JSON (secret). */
  FIREBASE_SERVICE_ACCOUNT_JSON: string;
  RESEND_API_KEY: string;
  /** Sender, for example `Oriz <sign-in@mail.oriz.in>` (a domain verified in Resend). */
  EMAIL_FROM: string;
  /** Name used in the email subject and body. Defaults to "your account". */
  APP_NAME?: string;
  /** Cloudflare Rate Limiting bindings. Without them an in-memory fallback is used. */
  IP_RATE_LIMITER?: RateLimitBinding;
  EMAIL_RATE_LIMITER?: RateLimitBinding;
}

export interface EmailLinkHandlerOptions {
  fetch?: typeof fetch;
  /** Current time in milliseconds since the epoch. */
  now?: () => number;
  tokenProvider?: GoogleTokenProvider;
  ipLimiter?: RateLimitBinding;
  emailLimiter?: RateLimitBinding;
}

export type EmailLinkErrorCode =
  | 'method-not-allowed'
  | 'bad-origin'
  | 'unsupported-media-type'
  | 'payload-too-large'
  | 'bad-request'
  | 'invalid-email'
  | 'invalid-continue-url'
  | 'captcha-failed'
  | 'captcha-unavailable'
  | 'rate-limited'
  | 'busy'
  | 'send-failed'
  | 'server-misconfigured';

/** Shared across requests in one isolate so the Google access token is reused for about 55 minutes. */
const defaultTokenProvider = new GoogleTokenProvider();

export function parseAllowedOrigins(value: string | undefined): Set<string> {
  const origins = new Set<string>();
  for (const part of (value ?? '').split(',')) {
    const trimmed = part.trim().replace(/\/+$/, '');
    if (trimmed) origins.add(trimmed);
  }
  return origins;
}

function corsHeaders(origin: string): Record<string, string> {
  return { 'access-control-allow-origin': origin, vary: 'Origin' };
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

function fail(status: number, error: EmailLinkErrorCode, headers: Record<string, string> = {}): Response {
  return json(status, { error }, headers);
}

interface EmailLinkBody {
  email: string;
  turnstileToken: string;
  continueUrl: string;
}

type Parsed = { ok: true; value: EmailLinkBody } | { ok: false; error: EmailLinkErrorCode };

function parseBody(raw: unknown, allowedOrigins: Set<string>): Parsed {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, error: 'bad-request' };
  const { email, turnstileToken, continueUrl } = raw as Record<string, unknown>;
  if (typeof email !== 'string') return { ok: false, error: 'invalid-email' };
  const trimmedEmail = email.trim();
  if (trimmedEmail.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(trimmedEmail)) {
    return { ok: false, error: 'invalid-email' };
  }
  if (typeof turnstileToken !== 'string' || !turnstileToken || turnstileToken.length > MAX_TOKEN_LENGTH) {
    return { ok: false, error: 'bad-request' };
  }
  if (typeof continueUrl !== 'string' || continueUrl.length > MAX_URL_LENGTH) {
    return { ok: false, error: 'invalid-continue-url' };
  }
  let url: URL;
  try {
    url = new URL(continueUrl);
  } catch {
    return { ok: false, error: 'invalid-continue-url' };
  }
  const localHttp = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  if ((url.protocol !== 'https:' && !localHttp) || !allowedOrigins.has(url.origin) || url.username || url.password) {
    return { ok: false, error: 'invalid-continue-url' };
  }
  return { ok: true, value: { email: trimmedEmail, turnstileToken, continueUrl: url.toString() } };
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function buildSignInEmail(link: string, appName: string): { subject: string; html: string; text: string } {
  const subject = `Your sign-in link for ${appName}`;
  const text = [
    `Use this link to sign in to ${appName}:`,
    '',
    link,
    '',
    'The link works once and expires soon.',
    'If you did not ask for it, you can ignore this email.',
  ].join('\n');
  const safeLink = escapeHtml(link);
  const html = [
    '<!doctype html><html><body style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5">',
    `<p>Use this link to sign in to ${escapeHtml(appName)}:</p>`,
    `<p><a href="${safeLink}">Sign in</a></p>`,
    '<p>The link works once and expires soon. If you did not ask for it, you can ignore this email.</p>',
    `<p style="font-size:13px;color:#555">If the button does not work, copy this address into your browser:<br>${safeLink}</p>`,
    '</body></html>',
  ].join('');
  return { subject, html, text };
}

async function verifyTurnstile(
  fetchFn: typeof fetch,
  secret: string,
  token: string,
  ip: string | null,
): Promise<'ok' | 'failed' | 'unavailable'> {
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set('remoteip', ip);
  let response: Response;
  try {
    response = await fetchFn(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
  } catch {
    return 'unavailable';
  }
  if (!response.ok) return 'unavailable';
  const data = (await response.json().catch(() => null)) as { success?: unknown } | null;
  return data?.success === true ? 'ok' : 'failed';
}

type SendOobResult = { ok: true; link: string } | { ok: false; status: number; error: EmailLinkErrorCode };

async function sendOobCode(
  fetchFn: typeof fetch,
  account: ServiceAccount,
  accessToken: string,
  email: string,
  continueUrl: string,
): Promise<SendOobResult> {
  const response = await fetchFn(identityToolkitSendOobCodeUrl(account.projectId), {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      requestType: 'EMAIL_SIGNIN',
      email,
      continueUrl,
      canHandleCodeInApp: true,
      returnOobLink: true,
    }),
  });
  const data = (await response.json().catch(() => null)) as {
    oobLink?: unknown;
    error?: { message?: unknown };
  } | null;
  if (response.ok && typeof data?.oobLink === 'string' && data.oobLink.startsWith('https://')) {
    return { ok: true, link: data.oobLink };
  }
  const message = typeof data?.error?.message === 'string' ? data.error.message : '';
  if (response.status === 429 || /QUOTA_EXCEEDED|RESOURCE_EXHAUSTED|TOO_MANY_ATTEMPTS/.test(message)) {
    return { ok: false, status: 503, error: 'busy' };
  }
  if (/INVALID_EMAIL/.test(message)) return { ok: false, status: 400, error: 'invalid-email' };
  if (/USER_DISABLED/.test(message)) {
    // Treat like success so the response does not reveal account state.
    return { ok: false, status: 202, error: 'send-failed' };
  }
  if (/CONTINUE_URI|UNAUTHORIZED_DOMAIN|PERMISSION_DENIED|CONFIGURATION_NOT_FOUND/.test(message)) {
    return { ok: false, status: 500, error: 'server-misconfigured' };
  }
  return { ok: false, status: 502, error: 'send-failed' };
}

/**
 * Creates the handler for `POST /auth/email-link` (and its CORS preflight).
 * Request body: `{ email, turnstileToken, continueUrl }`. Success is always `202 { ok: true }`.
 */
export function createEmailLinkHandler(
  env: EmailLinkEnv,
  options: EmailLinkHandlerOptions = {},
): (request: Request) => Promise<Response> {
  const fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
  const now = options.now ?? Date.now;
  const tokenProvider = options.tokenProvider ?? defaultTokenProvider;
  const ipLimiter = options.ipLimiter ?? env.IP_RATE_LIMITER ?? fallbackIpLimiter;
  const emailLimiter = options.emailLimiter ?? env.EMAIL_RATE_LIMITER ?? fallbackEmailLimiter;
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
  const appName = env.APP_NAME?.trim() || 'your account';

  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin');
    if (!origin || !allowedOrigins.has(origin)) return fail(403, 'bad-origin');
    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          'access-control-allow-methods': 'POST, OPTIONS',
          'access-control-allow-headers': 'content-type',
          'access-control-max-age': '86400',
        },
      });
    }
    if (request.method !== 'POST') return fail(405, 'method-not-allowed', { ...cors, allow: 'POST, OPTIONS' });

    if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
      return fail(415, 'unsupported-media-type', cors);
    }
    const declaredLength = Number(request.headers.get('content-length') ?? '0');
    if (declaredLength > MAX_BODY_BYTES) return fail(413, 'payload-too-large', cors);
    const bytes = new Uint8Array(MAX_BODY_BYTES);
    let length = 0;
    const reader = request.body?.getReader();
    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value.byteLength > MAX_BODY_BYTES - length) {
            // Do not let a slow or failed cancellation delay the size-limit response.
            void reader.cancel().catch(() => {});
            return fail(413, 'payload-too-large', cors);
          }
          bytes.set(value, length);
          length += value.byteLength;
        }
      } finally {
        reader.releaseLock();
      }
    }
    const text = new TextDecoder().decode(bytes.subarray(0, length));
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return fail(400, 'bad-request', cors);
    }
    const parsed = parseBody(raw, allowedOrigins);
    if (!parsed.ok) return fail(400, parsed.error, cors);
    const { email, turnstileToken, continueUrl } = parsed.value;

    if (!env.TURNSTILE_SECRET || !env.FIREBASE_SERVICE_ACCOUNT_JSON || !env.RESEND_API_KEY || !env.EMAIL_FROM) {
      console.error('auth email-link: missing configuration');
      return fail(500, 'server-misconfigured', cors);
    }

    const ip = request.headers.get('cf-connecting-ip');
    const rateLimited = { ...cors, 'retry-after': '60' };
    if (!(await ipLimiter.limit({ key: `ip:${ip ?? 'unknown'}` })).success)
      return fail(429, 'rate-limited', rateLimited);

    const captcha = await verifyTurnstile(fetchFn, env.TURNSTILE_SECRET, turnstileToken, ip);
    if (captcha === 'failed') return fail(403, 'captcha-failed', cors);
    if (captcha === 'unavailable') return fail(503, 'captcha-unavailable', cors);

    // Hash the address so the limiter key never holds the raw email.
    const emailKey = `email:${await sha256Hex(email.toLowerCase())}`;
    if (!(await emailLimiter.limit({ key: emailKey })).success) return fail(429, 'rate-limited', rateLimited);

    let account: ServiceAccount;
    try {
      account = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT_JSON);
    } catch {
      console.error('auth email-link: service account JSON is invalid');
      return fail(500, 'server-misconfigured', cors);
    }

    let accessToken: string;
    try {
      accessToken = await tokenProvider.getAccessToken(account, { fetch: fetchFn, now: now() });
    } catch (error) {
      const status = error instanceof Error && 'status' in error ? String(error.status) : 'unknown';
      console.error(`auth email-link: Google token exchange failed (${status})`);
      return fail(502, 'send-failed', cors);
    }

    let oob: SendOobResult;
    try {
      oob = await sendOobCode(fetchFn, account, accessToken, email, continueUrl);
    } catch {
      console.error('auth email-link: sendOobCode request failed');
      return fail(502, 'send-failed', cors);
    }
    if (!oob.ok) {
      if (oob.status === 202) return json(202, { ok: true }, cors);
      console.error(`auth email-link: sendOobCode returned ${oob.error}`);
      return fail(oob.status, oob.error, cors);
    }

    const message = buildSignInEmail(oob.link, appName);
    let sent: Response;
    try {
      sent = await fetchFn(RESEND_EMAILS_URL, {
        method: 'POST',
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: env.EMAIL_FROM, to: [email], ...message }),
      });
    } catch {
      console.error('auth email-link: Resend request failed');
      return fail(502, 'send-failed', cors);
    }
    if (!sent.ok) {
      console.error(`auth email-link: Resend returned ${sent.status}`);
      return sent.status === 429 ? fail(503, 'busy', cors) : fail(502, 'send-failed', cors);
    }
    return json(202, { ok: true }, cors);
  };
}
