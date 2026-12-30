import type { FetchLike } from '../src/index.js';

export interface FakeCall {
  url: string;
  method: string;
  body: unknown;
}

/** A fetch stand-in: records each call and answers from a list of queued responses. No network. */
export function fakeFetch(responses: Array<{ status?: number; body: unknown } | Error>): {
  fetch: FetchLike;
  calls: FakeCall[];
} {
  const calls: FakeCall[] = [];
  const queue = [...responses];
  const fetch: FetchLike = async (url, init) => {
    calls.push({
      url,
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    const next = queue.shift();
    if (!next) throw new Error('fakeFetch: no response queued');
    if (next instanceof Error) throw next;
    return new Response(JSON.stringify(next.body), {
      status: next.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { fetch, calls };
}
