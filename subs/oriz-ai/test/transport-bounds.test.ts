import { describe, expect, it, vi } from 'vitest';
import { post } from '../src/chain.js';
import { createAiClient } from '../src/client.js';
import { OzAiError, ProviderError } from '../src/core.js';
import { geminiWebChat } from '../src/node/gemini-web.js';
import { readAnthropic, readDeltas, readErrorBody, readSseData, ResponseLimitError } from '../src/sse.js';

const MiB = 1024 * 1024;
const encoder = new TextEncoder();
const messages = [{ role: 'user' as const, content: 'hi' }];

function response(chunks: Uint8Array[], contentType: string, options: { status?: number; open?: boolean } = {}) {
  let index = 0;
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks[index++];
      if (chunk) controller.enqueue(chunk);
      else if (!options.open) controller.close();
    },
    cancel,
  }, { highWaterMark: 0 });
  return {
    res: new Response(body, { status: options.status ?? 200, headers: { 'content-type': contentType } }),
    cancel,
  };
}

const collect = async <T>(stream: AsyncIterable<T>): Promise<T[]> => {
  const values: T[] = [];
  for await (const value of stream) values.push(value);
  return values;
};

function jsonOfSize(size: number): Uint8Array {
  const prefix = '{"choices":[{"message":{"content":"ok"}}],"padding":"';
  const suffix = '"}';
  return encoder.encode(prefix + 'x'.repeat(size - prefix.length - suffix.length) + suffix);
}

describe('bounded chat transport', () => {
  it('decodes split UTF-8, CRLF, multiple events, EOF and metadata before the first delta', async () => {
    const content = '雪🙂';
    const wire = encoder.encode(`data: ${JSON.stringify({ id: 'first', created: 42, choices: [{ delta: { content } }] })}\r\n\r\ndata: ${JSON.stringify({ id: 'later', choices: [{ delta: { content: 'tail' } }] })}`);
    const split = wire.indexOf(0xe9);
    const { res } = response([wire.subarray(0, split + 1), wire.subarray(split + 1, split + 3), wire.subarray(split + 3)], 'text/event-stream');
    const events: unknown[] = [];
    for await (const delta of readDeltas(res, { onMeta: (meta) => events.push(meta) })) events.push(delta.content);
    expect(events).toEqual([{ id: 'first', created: 42 }, content, 'tail']);
  });

  it('stops at DONE and cancels without reading subsequent chunks', async () => {
    const { res, cancel } = response([encoder.encode('data: one\n\ndata: [DONE]\n'), encoder.encode('data: ignored\n')], 'text/event-stream', { open: true });
    expect(await collect(readSseData(res))).toEqual(['one']);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('cancels when the caller stops consuming an SSE response', async () => {
    const { res, cancel } = response([encoder.encode('data: one\ndata: two\n')], 'text/event-stream', { open: true });
    for await (const _data of readSseData(res)) break;
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('accepts an inclusive 1 MiB SSE line and rejects a larger unterminated line before decoding it', async () => {
    const boundary = encoder.encode(`data: ${'x'.repeat(MiB - 6)}`);
    expect((await collect(readSseData(response([boundary], 'text/event-stream').res)))[0]).toHaveLength(MiB - 6);
    const oversized = response([boundary, encoder.encode('x')], 'text/event-stream', { open: true });
    await expect(collect(readSseData(oversized.res))).rejects.toMatchObject({ name: 'ResponseLimitError', limit: 'sse-line' });
    expect(oversized.cancel).toHaveBeenCalledOnce();
  });

  it('rejects an oversized SSE line in one chunk', async () => {
    const oversized = response([encoder.encode(`data: ${'x'.repeat(MiB)}\n`)], 'text/event-stream', { open: true });
    await expect(collect(readSseData(oversized.res))).rejects.toBeInstanceOf(ResponseLimitError);
    expect(oversized.cancel).toHaveBeenCalledOnce();
  });

  it('accepts 8 MiB of SSE framing and rejects the next byte', async () => {
    const line = encoder.encode(`:${'x'.repeat(MiB - 2)}\n`);
    expect(await collect(readSseData(response(Array(8).fill(line), 'text/event-stream').res))).toEqual([]);
    const oversized = response([...Array(8).fill(line), encoder.encode(':')], 'text/event-stream', { open: true });
    await expect(collect(readSseData(oversized.res))).rejects.toMatchObject({ name: 'ResponseLimitError', limit: 'response' });
    expect(oversized.cancel).toHaveBeenCalledOnce();
  });

  it('rejects a single oversized response chunk before processing contained events', async () => {
    const wire = new Uint8Array(8 * MiB + 1);
    wire.set(encoder.encode('data: one\n'));
    const oversized = response([wire], 'text/event-stream', { open: true });
    const values: string[] = [];
    await expect((async () => { for await (const data of readSseData(oversized.res)) values.push(data); })()).rejects.toMatchObject({ limit: 'response' });
    expect(values).toEqual([]);
    expect(oversized.cancel).toHaveBeenCalledOnce();
  });

  it('accepts exactly 8 MiB JSON and rejects larger OpenAI and Anthropic JSON before parsing', async () => {
    const boundary = jsonOfSize(8 * MiB);
    expect(await collect(readDeltas(response([boundary], 'application/json').res))).toEqual([{ content: 'ok' }]);
    for (const read of [readDeltas, readAnthropic]) {
      const oversized = response([boundary, encoder.encode('x')], 'application/json', { open: true });
      await expect(collect(read(oversized.res))).rejects.toMatchObject({ name: 'ResponseLimitError', limit: 'response' });
      expect(oversized.cancel).toHaveBeenCalledOnce();
    }
    const single = response([jsonOfSize(8 * MiB + 1)], 'application/json', { open: true });
    await expect(collect(readDeltas(single.res))).rejects.toMatchObject({ limit: 'response' });
    expect(single.cancel).toHaveBeenCalledOnce();
  });

  it('decodes split UTF-8 in JSON for both provider formats', async () => {
    for (const [wire, read] of [
      [JSON.stringify({ choices: [{ message: { content: '雪🙂' } }] }), readDeltas],
      [JSON.stringify({ content: [{ type: 'text', text: '雪🙂' }] }), readAnthropic],
    ] as const) {
      const bytes = encoder.encode(wire);
      const split = bytes.indexOf(0xe9);
      const { res } = response([bytes.subarray(0, split + 1), bytes.subarray(split + 1, split + 2), bytes.subarray(split + 2)], 'application/json');
      expect(await collect(read(res))).toEqual([{ content: '雪🙂' }]);
    }
  });

  it('bounds HTTP error prefixes, cancels, and preserves the public 500-character excerpt', async () => {
    const body = encoder.encode('a'.repeat(8191) + '雪' + 'x'.repeat(MiB));
    const prefix = response([body], 'text/plain', { status: 429, open: true });
    expect(await readErrorBody(prefix.res)).toBe('a'.repeat(8191) + '\ufffd');
    expect(prefix.cancel).toHaveBeenCalledOnce();
    const error = response([body], 'text/plain', { status: 429, open: true });
    const fetch = vi.fn(async () => error.res) as unknown as typeof globalThis.fetch;
    const result = await collect(post(fetch, 'https://example.invalid', { messages }, new AbortController().signal)).catch((err: unknown) => err);
    expect(result).toBeInstanceOf(ProviderError);
    expect((result as ProviderError).status).toBe(429);
    expect((result as ProviderError).body).toBe('a'.repeat(500));
    expect(error.cancel).toHaveBeenCalledOnce();
  });

  it('unlocks bounded readers even when cancellation rejects', async () => {
    for (const read of [readDeltas, readAnthropic, readSseData]) {
      const body = new ReadableStream<Uint8Array>({
        start(controller) { controller.enqueue(new Uint8Array(8 * MiB + 1)); },
        cancel() { throw new Error('cancel failed'); },
      });
      const res = new Response(body, { headers: { 'content-type': 'text/event-stream' } });
      await expect(collect<unknown>(read(res))).rejects.toMatchObject({ name: 'ResponseLimitError' });
      expect(body.locked).toBe(false);
    }
    for (const read of [readDeltas, readAnthropic]) {
      const body = new ReadableStream<Uint8Array>({
        start(controller) { controller.enqueue(new Uint8Array(8 * MiB + 1)); },
        cancel() { throw new Error('cancel failed'); },
      });
      await expect(collect(read(new Response(body)))).rejects.toMatchObject({ name: 'ResponseLimitError' });
      expect(body.locked).toBe(false);
    }
    const errorBody = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(encoder.encode('x'.repeat(8192))); },
      cancel() { throw new Error('cancel failed'); },
    });
    expect(await readErrorBody(new Response(errorBody))).toBe('x'.repeat(8192));
    expect(errorBody.locked).toBe(false);
    const earlyBody = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(encoder.encode('data: first\n')); },
      cancel() { throw new Error('cancel failed'); },
    });
    for await (const _data of readSseData(new Response(earlyBody))) break;
    expect(earlyBody.locked).toBe(false);
  });

  it('bounds and unlocks Gemini bootstrap HTTP errors without losing status or retry metadata', async () => {
    const { res, cancel } = response([encoder.encode('x'.repeat(8193))], 'text/plain', { status: 429, open: true });
    res.headers.set('retry-after', '45');
    const fetch = vi.fn(async () => res) as unknown as typeof globalThis.fetch;
    const error = await collect(geminiWebChat(fetch, {
      cookie: '__Secure-1PSID=test', model: 'test', messages,
      signal: new AbortController().signal, nowMs: 0,
    })).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ status: 429, retryAfter: '45', body: 'x'.repeat(300) });
    expect(cancel).toHaveBeenCalledOnce();
    expect(res.body?.locked).toBe(false);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('does not replay a response-limit failure after a yielded delta', async () => {
    const first = encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: 'partial' } }] })}\n`);
    const oversized = response([first, encoder.encode('x'.repeat(MiB + 1))], 'text/event-stream', { open: true });
    const fetch = vi.fn(async () => oversized.res) as unknown as typeof globalThis.fetch;
    const client = createAiClient({
      fetch, storage: null, defaultRetries: 0,
      enabled: { g4f: false, 'g4f-oss': false, 'g4f-nvidia': false, 'g4f-groq': false, 'g4f-community': false, grexlabs: false },
      keys: { groq: 'test' },
    });
    const values: string[] = [];
    const error = await (async () => { for await (const delta of client.chat({ messages })) values.push(delta.content); })().catch((err: unknown) => err);
    expect(values).toEqual(['partial']);
    expect(error).toBeInstanceOf(OzAiError);
    expect(error).toMatchObject({ partial: true, provider: 'pollinations', cause: { name: 'ResponseLimitError', limit: 'sse-line' } });
    expect(fetch).toHaveBeenCalledOnce();
    expect(oversized.cancel).toHaveBeenCalledOnce();
  });
});
