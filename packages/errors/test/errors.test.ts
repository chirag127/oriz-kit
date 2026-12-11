import { describe, expect, it } from 'vitest';
import {
  buildEnvelope,
  buildEvent,
  parseDsn,
  parseStack,
  scrubText,
  scrubUrl,
  startErrorReporting,
} from '../src/index.js';

const DSN = 'https://abc123def456@o1.ingest.de.sentry.io/4500000000000001';

type Listener = (event: Event) => void;

function fakeTarget(href = 'https://oriz.in/tools/?q=secret#frag') {
  const listeners = new Map<string, Set<Listener>>();
  const url = new URL(href);
  return {
    listeners,
    location: { href, origin: url.origin } as Location,
    addEventListener: (type: string, fn: Listener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(fn);
    },
    removeEventListener: (type: string, fn: Listener) => {
      listeners.get(type)?.delete(fn);
    },
    emit(type: string, init: Record<string, unknown>) {
      for (const fn of listeners.get(type) ?? []) fn(init as unknown as Event);
    },
  };
}

function fakeFetch(status = 200) {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetch = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response('{}', { status });
  };
  return { fetch, calls };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('parseDsn', () => {
  it('builds the envelope URL with the public key as a query parameter', () => {
    const dsn = parseDsn(DSN);
    expect(dsn).toEqual({
      publicKey: 'abc123def456',
      host: 'o1.ingest.de.sentry.io',
      projectId: '4500000000000001',
      envelopeUrl:
        'https://o1.ingest.de.sentry.io/api/4500000000000001/envelope/?sentry_version=7&sentry_key=abc123def456',
    });
  });

  it('returns null for empty, http, keyless or non-numeric project DSNs', () => {
    for (const bad of [undefined, '', '  ', 'not a url', 'http://k@h/1', 'https://h/1', 'https://k@h/abc']) {
      expect(parseDsn(bad)).toBeNull();
    }
  });
});

describe('scrubbing', () => {
  it('drops query strings and fragments from URLs', () => {
    expect(scrubUrl('https://oriz.in/a/?token=x#y')).toBe('https://oriz.in/a/');
    expect(scrubUrl('relative/path?x=1')).toBe('relative/path');
  });

  it('masks emails, long numbers and URL queries in messages, and caps length', () => {
    const text = scrubText('user a.b+c@example.co.in card 4111 1111 1111 1111 at https://x.io/p?k=v failed');
    expect(text).toBe('user [email] card [number] at https://x.io/p failed');
    expect(scrubText('x'.repeat(600))).toHaveLength(503);
  });
});

describe('parseStack', () => {
  it('reads Chrome and Firefox frames, oldest first, marking in-app frames', () => {
    const chrome = [
      'TypeError: boom',
      '    at render (https://oriz.in/_next/static/chunks/a.js?v=1:10:5)',
      '    at https://cdn.example.com/lib.js:2:3',
    ].join('\n');
    const frames = parseStack(chrome, 'https://oriz.in');
    expect(frames).toEqual([
      { filename: 'https://cdn.example.com/lib.js', function: '?', lineno: 2, colno: 3, in_app: false },
      { filename: 'https://oriz.in/_next/static/chunks/a.js', function: 'render', lineno: 10, colno: 5, in_app: true },
    ]);
    const gecko = parseStack('click@https://oriz.in/b.js:4:9\n', 'https://oriz.in');
    expect(gecko).toEqual([{ filename: 'https://oriz.in/b.js', function: 'click', lineno: 4, colno: 9, in_app: true }]);
    expect(parseStack(undefined)).toEqual([]);
  });
});

describe('buildEvent and buildEnvelope', () => {
  it('has no user, sets infer_ip never, and scrubs the page URL', () => {
    const event = buildEvent(new RangeError('bad me@x.com'), 'onerror', {
      pageUrl: 'https://oriz.in/settings/?email=me@x.com',
      release: 'oriz-in@1',
      environment: 'production',
      now: () => 1_700_000_000_000,
      randomId: () => 'f'.repeat(32),
    });
    expect(event.sdk.settings.infer_ip).toBe('never');
    expect(event.request).toEqual({ url: 'https://oriz.in/settings/' });
    expect(event.exception.values[0]).toMatchObject({ type: 'RangeError', value: 'bad [email]' });
    expect(event.timestamp).toBe(1_700_000_000);
    expect(JSON.stringify(event)).not.toMatch(/user|cookie|me@x\.com/);
  });

  it('handles strings and plain objects', () => {
    expect(buildEvent('plain', 'manual').exception.values[0]).toMatchObject({ type: 'Error', value: 'plain' });
    expect(buildEvent({ a: 1 }, 'manual').exception.values[0]).toMatchObject({ type: 'Object', value: '{"a":1}' });
  });

  it('writes three newline-delimited JSON lines', () => {
    const dsn = parseDsn(DSN);
    if (!dsn) throw new Error('dsn');
    const event = buildEvent(new Error('x'), 'manual', { randomId: () => 'a'.repeat(32) });
    const lines = buildEnvelope(event, dsn, new Date('2026-12-11T00:00:00Z')).trimEnd().split('\n');
    expect(lines).toHaveLength(3);
    expect(JSON.parse(lines[0] ?? '')).toMatchObject({ event_id: 'a'.repeat(32), sent_at: '2026-12-11T00:00:00.000Z' });
    expect(JSON.parse(lines[1] ?? '')).toEqual({ type: 'event', content_type: 'application/json' });
    expect(JSON.parse(lines[2] ?? '')).toMatchObject({ event_id: 'a'.repeat(32), level: 'error' });
  });
});

describe('startErrorReporting', () => {
  it('stays off without a valid DSN and adds no listeners', () => {
    const target = fakeTarget();
    const reporter = startErrorReporting({ dsn: '', target, fetch: fakeFetch().fetch });
    expect(reporter.active).toBe(false);
    expect(target.listeners.size).toBe(0);
  });

  it('sends a sampled uncaught error with no credentials and stops on stop()', async () => {
    const target = fakeTarget();
    const net = fakeFetch();
    const reporter = startErrorReporting({ dsn: DSN, target, fetch: net.fetch, random: () => 0, sampleRate: 0.1 });
    target.emit('error', { error: new Error('first'), message: 'first' });
    await flush();
    expect(net.calls).toHaveLength(1);
    const call = net.calls[0];
    expect(call?.url).toContain('/api/4500000000000001/envelope/?sentry_version=7&sentry_key=abc123def456');
    expect(call?.init).toMatchObject({ method: 'POST', credentials: 'omit', keepalive: true });
    expect(String(call?.init?.body)).toContain('"url":"https://oriz.in/tools/"');
    expect(String(call?.init?.body)).not.toContain('secret');
    reporter.stop();
    reporter.stop();
    expect(target.listeners.get('error')?.size).toBe(0);
    target.emit('error', { error: new Error('after stop') });
    await flush();
    expect(net.calls).toHaveLength(1);
  });

  it('skips errors outside the sample, duplicates, noise and filtered errors, and caps per page', async () => {
    const target = fakeTarget();
    const net = fakeFetch();
    let roll = 0.5;
    const reporter = startErrorReporting({
      dsn: DSN,
      target,
      fetch: net.fetch,
      random: () => roll,
      sampleRate: 0.1,
      maxEvents: 2,
      filter: (error) => !(error instanceof Error && error.message === 'ignored'),
    });
    expect(await reporter.capture(new Error('not sampled'))).toBe(false);
    roll = 0;
    expect(await reporter.capture(new Error('Script error.'))).toBe(false);
    expect(await reporter.capture(new Error('ignored'))).toBe(false);
    expect(await reporter.capture(new Error('one'))).toBe(true);
    expect(await reporter.capture(new Error('one'))).toBe(false);
    target.emit('unhandledrejection', { reason: new Error('two') });
    await flush();
    expect(await reporter.capture(new Error('three'))).toBe(false);
    expect(net.calls).toHaveLength(2);
    expect(String(net.calls[1]?.init?.body)).toContain('onunhandledrejection');
  });

  it('never throws when the network fails', async () => {
    const target = fakeTarget();
    const reporter = startErrorReporting({
      dsn: DSN,
      target,
      fetch: async () => {
        throw new TypeError('offline');
      },
      random: () => 0,
    });
    await expect(reporter.capture(new Error('x'))).resolves.toBe(false);
  });
});
