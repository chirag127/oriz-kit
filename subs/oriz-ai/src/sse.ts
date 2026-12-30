import type { ChatDelta } from './core.js';

export interface ChunkMeta {
  id?: string;
  created?: number;
}

interface Chunk {
  id?: string;
  created?: number;
  choices?: Array<{
    delta?: { content?: string | null; tool_calls?: unknown[] };
    message?: { content?: string | null; tool_calls?: unknown[] };
  }>;
  error?: { message?: string } | string;
}

function toDelta(chunk: Chunk): ChatDelta | null {
  if (chunk.error) {
    throw new Error(typeof chunk.error === 'string' ? chunk.error : (chunk.error.message ?? 'stream error'));
  }
  const part = chunk.choices?.[0]?.delta ?? chunk.choices?.[0]?.message;
  const content = part?.content ?? '';
  const toolCalls = part?.tool_calls;
  if (!content && !toolCalls?.length) return null;
  return toolCalls?.length ? { content, tool_calls: toolCalls } : { content };
}

const isSse = (res: Response) =>
  Boolean(res.body) && (res.headers.get('content-type') ?? '').includes('text/event-stream');

const RESPONSE_BYTES = 8 * 1024 * 1024;
const SSE_LINE_BYTES = 1024 * 1024;
const ERROR_BODY_BYTES = 8 * 1024;

/** A successful response exceeded a transport limit, before any further output was parsed. */
export class ResponseLimitError extends Error {
  readonly limit: 'response' | 'sse-line';

  constructor(limit: 'response' | 'sse-line') {
    super(limit === 'response' ? 'AI response exceeds 8 MiB' : 'AI SSE line exceeds 1 MiB');
    this.name = 'ResponseLimitError';
    this.limit = limit;
  }
}

/** Reads a bounded UTF-8 response before parsing JSON. */
async function readJson(res: Response): Promise<unknown> {
  if (!res.body) return JSON.parse('');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      bytes += value.byteLength;
      if (bytes > RESPONSE_BYTES) throw new ResponseLimitError('response');
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Cancellation failure must not replace the response error.
    } finally {
      reader.releaseLock();
    }
  }
}

/** Reads at most 8 KiB of an HTTP error body; callers choose their public character excerpt. */
export async function readErrorBody(res: Response): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let remaining = ERROR_BODY_BYTES;
  let text = '';
  try {
    while (remaining > 0) {
      const { value, done } = await reader.read();
      if (done) break;
      const prefix = value.subarray(0, remaining);
      remaining -= prefix.byteLength;
      text += decoder.decode(prefix, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Cancellation failure must not replace the response error.
    } finally {
      reader.releaseLock();
    }
  }
}

/** Yields each `data:` line, including an unterminated EOF line. Stops at `[DONE]`. */
export async function* readSseData(res: Response): AsyncGenerator<string> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let lineBytes = 0;
  let totalBytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        const line = (buffer + decoder.decode()).trim();
        if (line.startsWith('data:')) {
          const data = line.slice(5).trim();
          if (data !== '[DONE]') yield data;
        }
        return;
      }
      totalBytes += value.byteLength;
      if (totalBytes > RESPONSE_BYTES) throw new ResponseLimitError('response');
      let start = 0;
      while (start < value.byteLength) {
        const newline = value.indexOf(10, start);
        const end = newline === -1 ? value.byteLength : newline;
        lineBytes += end - start;
        if (lineBytes > SSE_LINE_BYTES) throw new ResponseLimitError('sse-line');
        buffer += decoder.decode(value.subarray(start, end), { stream: true });
        if (newline === -1) break;
        const line = (buffer + decoder.decode()).trim();
        buffer = '';
        lineBytes = 0;
        start = newline + 1;
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') return;
        yield data;
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Cancellation failure must not replace the response error.
    } finally {
      reader.releaseLock();
    }
  }
}

function parse<T>(data: string): T | undefined {
  try {
    return JSON.parse(data) as T;
  } catch {
    return undefined;
  }
}

/**
 * Reads an OpenAI chat response (SSE or plain JSON) as deltas. Empty deltas are skipped.
 * When `onMeta` is provided, it is called once with the response's `id` and `created` before any delta is yielded.
 */
export async function* readDeltas(
  res: Response,
  opts: { onMeta?: (meta: ChunkMeta) => void } = {},
): AsyncGenerator<ChatDelta> {
  if (!isSse(res)) {
    const chunk = (await readJson(res)) as Chunk;
    opts.onMeta?.({
      ...(typeof chunk.id === 'string' && { id: chunk.id }),
      ...(typeof chunk.created === 'number' && { created: chunk.created }),
    });
    const delta = toDelta(chunk);
    if (delta) yield delta;
    return;
  }
  let metaSent = false;
  for await (const data of readSseData(res)) {
    const chunk = parse<Chunk>(data);
    if (!chunk) continue;
    if (!metaSent && (typeof chunk.id === 'string' || typeof chunk.created === 'number')) {
      metaSent = true;
      opts.onMeta?.({
        ...(typeof chunk.id === 'string' && { id: chunk.id }),
        ...(typeof chunk.created === 'number' && { created: chunk.created }),
      });
    }
    const delta = toDelta(chunk);
    if (delta) {
      // Freshness is judged before the first delta only; later ids never abort a started answer.
      metaSent = true;
      yield delta;
    }
  }
}

interface AnthropicEvent {
  type?: string;
  delta?: { type?: string; text?: string; stop_reason?: string };
  content?: Array<{ type?: string; text?: string }>;
  stop_reason?: string;
  error?: { message?: string };
}

/** Reads an Anthropic Messages API response (SSE or JSON). Only `text_delta` text is kept; thinking is skipped. */
export async function* readAnthropic(res: Response): AsyncGenerator<ChatDelta> {
  if (!isSse(res)) {
    const json = (await readJson(res)) as AnthropicEvent;
    if (json.error) throw new Error(json.error.message ?? 'Anthropic error');
    const text = (json.content ?? [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text ?? '')
      .join('');
    if (json.stop_reason === 'refusal' && !text) throw new Error('Anthropic declined the request (refusal)');
    if (text) yield { content: text };
    return;
  }
  let sent = false;
  for await (const data of readSseData(res)) {
    const event = parse<AnthropicEvent>(data);
    if (!event) continue;
    if (event.type === 'error') throw new Error(event.error?.message ?? 'Anthropic stream error');
    if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta' && event.delta.text) {
      sent = true;
      yield { content: event.delta.text };
    }
    if (event.type === 'message_delta' && event.delta?.stop_reason === 'refusal' && !sent) {
      throw new Error('Anthropic declined the request (refusal)');
    }
  }
}

/** Reads a stream of text pieces (Chrome Prompt API) as deltas. */
export async function* readText(stream: ReadableStream<string>): AsyncGenerator<ChatDelta> {
  const reader = stream.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      if (value) yield { content: value };
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Cancellation failure must not replace the response error.
    } finally {
      reader.releaseLock();
    }
  }
}
