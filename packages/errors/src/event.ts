// Builds a minimal Sentry error event and envelope. No user, no cookies, no headers, no breadcrumbs, no
// replay. Query strings and fragments are cut from every URL, and email-like text is masked.
// Envelope format: https://develop.sentry.dev/sdk/data-model/envelopes/
// SDK interface (infer_ip): https://develop.sentry.dev/sdk/data-model/event-payloads/sdk/

import type { ParsedDsn } from './dsn.js';

export const SDK_NAME = 'oriz.errors';
export const SDK_VERSION = '0.1.0';
const MAX_MESSAGE = 500;
const MAX_FRAMES = 30;

export interface StackFrame {
  readonly filename: string;
  readonly function: string;
  readonly lineno?: number;
  readonly colno?: number;
  readonly in_app: boolean;
}

export interface ErrorEvent {
  readonly event_id: string;
  readonly timestamp: number;
  readonly platform: 'javascript';
  readonly level: 'error';
  readonly release?: string;
  readonly environment?: string;
  readonly sdk: { readonly name: string; readonly version: string; readonly settings: { readonly infer_ip: 'never' } };
  readonly request?: { readonly url: string };
  readonly tags?: Readonly<Record<string, string>>;
  readonly exception: {
    readonly values: ReadonlyArray<{
      readonly type: string;
      readonly value: string;
      readonly mechanism: { readonly type: string; readonly handled: boolean };
      readonly stacktrace?: { readonly frames: readonly StackFrame[] };
    }>;
  };
}

export interface EventContext {
  readonly release?: string | undefined;
  readonly environment?: string | undefined;
  readonly tags?: Readonly<Record<string, string>> | undefined;
  /** Page URL. Only origin and path are kept. */
  readonly pageUrl?: string | undefined;
  /** Origin whose scripts count as "in app" frames. */
  readonly appOrigin?: string | undefined;
  readonly now?: (() => number) | undefined;
  readonly randomId?: (() => string) | undefined;
}

/** Keeps origin and path only: query strings and fragments often carry tokens or personal data. */
export function scrubUrl(value: string): string {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? `${url.origin}${url.pathname}` : url.protocol;
  } catch {
    return value.replace(/[?#].*$/, '');
  }
}

/** Masks email addresses and long digit runs (phone, card or account numbers), then trims. */
export function scrubText(text: string): string {
  const masked = text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/\d[\d -]{7,}\d/g, '[number]')
    .replace(/https?:\/\/[^\s'")]+/g, (match) => scrubUrl(match));
  return masked.length > MAX_MESSAGE ? `${masked.slice(0, MAX_MESSAGE)}...` : masked;
}

// Chrome/Edge: "    at fn (https://x/a.js:1:2)" or "    at https://x/a.js:1:2".
const CHROME_FRAME = /^\s*at (?:(.+?) \()?((?:https?|blob|webpack|file):[^\s)]+?):(\d+):(\d+)\)?\s*$/;
// Firefox/Safari: "fn@https://x/a.js:1:2".
const GECKO_FRAME = /^\s*(.*?)@((?:https?|blob|webpack|file):[^\s]+?):(\d+):(\d+)\s*$/;

/** Parses an Error stack into Sentry frames, oldest call first (Sentry's order). */
export function parseStack(stack: string | undefined, appOrigin?: string): StackFrame[] {
  if (!stack) {
    return [];
  }
  const frames: StackFrame[] = [];
  for (const line of stack.split('\n')) {
    const match = CHROME_FRAME.exec(line) ?? GECKO_FRAME.exec(line);
    if (!match) {
      continue;
    }
    const filename = scrubUrl(match[2] ?? '');
    frames.push({
      filename,
      function: match[1]?.trim() || '?',
      lineno: Number(match[3]),
      colno: Number(match[4]),
      in_app: appOrigin ? filename.startsWith(appOrigin) : true,
    });
    if (frames.length >= MAX_FRAMES) {
      break;
    }
  }
  return frames.reverse();
}

function defaultRandomId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Turns any thrown value into a Sentry event with no personal data. */
export function buildEvent(error: unknown, mechanism: string, context: EventContext = {}): ErrorEvent {
  const err = error instanceof Error ? error : undefined;
  const type = err?.name || (typeof error === 'object' && error !== null ? 'Object' : 'Error');
  const rawValue = err ? err.message : typeof error === 'string' ? error : safeString(error);
  const frames = parseStack(err?.stack, context.appOrigin);
  return {
    event_id: (context.randomId ?? defaultRandomId)(),
    timestamp: (context.now ?? Date.now)() / 1000,
    platform: 'javascript',
    level: 'error',
    ...(context.release ? { release: context.release } : {}),
    ...(context.environment ? { environment: context.environment } : {}),
    sdk: { name: SDK_NAME, version: SDK_VERSION, settings: { infer_ip: 'never' } },
    ...(context.pageUrl ? { request: { url: scrubUrl(context.pageUrl) } } : {}),
    ...(context.tags ? { tags: context.tags } : {}),
    exception: {
      values: [
        {
          type,
          value: scrubText(rawValue || '(no message)'),
          mechanism: { type: mechanism, handled: false },
          ...(frames.length > 0 ? { stacktrace: { frames } } : {}),
        },
      ],
    },
  };
}

function safeString(value: unknown): string {
  try {
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  } catch {
    return String(value);
  }
}

/** Newline-delimited envelope: envelope header, item header, event payload. */
export function buildEnvelope(event: ErrorEvent, dsn: ParsedDsn, now: Date = new Date()): string {
  const payload = JSON.stringify(event);
  const header = JSON.stringify({
    event_id: event.event_id,
    sent_at: now.toISOString(),
    sdk: { name: SDK_NAME, version: SDK_VERSION },
    dsn: `https://${dsn.publicKey}@${dsn.host}/${dsn.projectId}`,
  });
  const itemHeader = JSON.stringify({ type: 'event', content_type: 'application/json' });
  return `${header}\n${itemHeader}\n${payload}\n`;
}
