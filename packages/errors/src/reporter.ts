// Listens for uncaught errors and unhandled promise rejections and sends a sample of them to Sentry.
// Call startErrorReporting only after the visitor consents, and call the returned stop() on withdrawal.
// No SDK is downloaded: the whole reporter is a few KB, and nothing is sent until an error happens.

import { parseDsn } from './dsn.js';
import { buildEnvelope, buildEvent, type EventContext } from './event.js';

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface ErrorReportingOptions {
  /** Sentry DSN (public). Empty or malformed means reporting stays off and start returns a no-op. */
  readonly dsn: string | undefined;
  /** Share of errors to send, 0 to 1. Default 0.1. */
  readonly sampleRate?: number | undefined;
  /** Most events sent per page view. Default 5. */
  readonly maxEvents?: number | undefined;
  readonly release?: string | undefined;
  readonly environment?: string | undefined;
  readonly tags?: Readonly<Record<string, string>> | undefined;
  /** Drop an error by returning false (for example browser-extension noise). */
  readonly filter?: ((error: unknown) => boolean) | undefined;
  /** Test hooks. */
  readonly target?: Pick<Window, 'addEventListener' | 'removeEventListener' | 'location'> | undefined;
  readonly fetch?: FetchLike | undefined;
  readonly random?: (() => number) | undefined;
  readonly now?: (() => number) | undefined;
}

export interface ErrorReporter {
  /** Removes the listeners. Safe to call more than once. */
  readonly stop: () => void;
  /** Reports one error by hand (still sampled and capped). Resolves true when it was sent. */
  readonly capture: (error: unknown) => Promise<boolean>;
  readonly active: boolean;
}

export const DEFAULT_SAMPLE_RATE = 0.1;
export const DEFAULT_MAX_EVENTS = 5;

// Errors from browser extensions and cross-origin scripts carry no useful detail.
const NOISE = [/^Script error\.?$/i, /ResizeObserver loop/i, /^(chrome|moz|safari)-extension:/i];

const INACTIVE: ErrorReporter = { stop: () => {}, capture: async () => false, active: false };

export function startErrorReporting(options: ErrorReportingOptions): ErrorReporter {
  const dsn = parseDsn(options.dsn);
  const target = options.target ?? (typeof window === 'undefined' ? undefined : window);
  const send = options.fetch ?? (typeof fetch === 'undefined' ? undefined : fetch);
  if (!dsn || !target || !send) {
    return INACTIVE;
  }
  const sampleRate = Math.min(1, Math.max(0, options.sampleRate ?? DEFAULT_SAMPLE_RATE));
  const maxEvents = Math.max(0, options.maxEvents ?? DEFAULT_MAX_EVENTS);
  const random = options.random ?? Math.random;
  const seen = new Set<string>();
  let sent = 0;
  let stopped = false;

  const context = (): EventContext => ({
    release: options.release,
    environment: options.environment,
    tags: options.tags,
    pageUrl: target.location?.href,
    appOrigin: target.location?.origin,
    now: options.now,
  });

  const report = async (error: unknown, mechanism: string): Promise<boolean> => {
    if (stopped || sent >= maxEvents) {
      return false;
    }
    if (options.filter && !options.filter(error)) {
      return false;
    }
    const text = error instanceof Error ? error.message : String(error);
    const message = error instanceof Error ? `${error.name}: ${text}` : text;
    if (NOISE.some((pattern) => pattern.test(text)) || seen.has(message)) {
      return false;
    }
    seen.add(message);
    if (random() >= sampleRate) {
      return false;
    }
    sent += 1;
    const event = buildEvent(error, mechanism, context());
    try {
      // A string body is text/plain, so the request needs no CORS preflight. keepalive lets it finish on unload.
      const res = await send(dsn.envelopeUrl, {
        method: 'POST',
        body: buildEnvelope(event, dsn),
        keepalive: true,
        credentials: 'omit',
        referrerPolicy: 'origin',
      });
      return res.ok;
    } catch {
      // Reporting must never throw into the page.
      return false;
    }
  };

  const onError = (event: Event): void => {
    const e = event as globalThis.ErrorEvent;
    void report(e.error ?? e.message, 'onerror');
  };
  const onRejection = (event: Event): void => {
    void report((event as PromiseRejectionEvent).reason, 'onunhandledrejection');
  };

  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);

  return {
    active: true,
    capture: (error: unknown) => report(error, 'manual'),
    stop: () => {
      if (stopped) {
        return;
      }
      stopped = true;
      target.removeEventListener('error', onError);
      target.removeEventListener('unhandledrejection', onRejection);
    },
  };
}
