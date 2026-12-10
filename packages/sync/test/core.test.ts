import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assertKey,
  createMemoryDocStore,
  createSyncStore,
  type DocStore,
  nextQuotaReset,
  parseSyncExport,
  SyncFormatError,
  type SyncRecord,
} from '../src/index.js';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T10:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

function spyStore(initial?: Map<string, SyncRecord>) {
  const docs = createMemoryDocStore(initial);
  const writeMany = vi.fn(docs.writeMany);
  return { docs: { ...docs, writeMany } as DocStore & { records: Map<string, SyncRecord> }, writeMany };
}

describe('debounced writes', () => {
  it('batches several changes into one write after the debounce', async () => {
    const { docs, writeMany } = spyStore();
    const store = createSyncStore(docs, { debounceMs: 1000, flushOnHide: false });
    store.set('a', 1);
    store.set('b', 2);
    store.set('a', 3);
    expect(store.status.status).toBe('pending');
    expect(store.status.pending).toBe(2);
    await vi.advanceTimersByTimeAsync(999);
    expect(writeMany).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(writeMany).toHaveBeenCalledTimes(1);
    expect(docs.records.get('a')?.value).toBe(3);
    expect(docs.records.get('b')?.value).toBe(2);
    expect(store.status.status).toBe('idle');
  });

  it('writes by maxWaitMs even when changes keep coming', async () => {
    const { docs, writeMany } = spyStore();
    const store = createSyncStore(docs, { debounceMs: 1000, maxWaitMs: 3000, flushOnHide: false });
    for (let i = 0; i < 5; i += 1) {
      store.set('k', i);
      await vi.advanceTimersByTimeAsync(800);
    }
    expect(writeMany).toHaveBeenCalledTimes(1);
  });

  it('reads pending values before they are written', async () => {
    const { docs } = spyStore();
    const store = createSyncStore(docs, { flushOnHide: false });
    store.set('x', { n: 1 });
    expect(await store.get('x')).toEqual({ n: 1 });
    store.delete('x');
    expect(await store.get('x')).toBeUndefined();
  });

  it('copies values so later caller mutations do not leak', async () => {
    const { docs } = spyStore();
    const store = createSyncStore(docs, { flushOnHide: false });
    const value = { list: [1] };
    store.set('v', value);
    value.list.push(2);
    await store.flush();
    expect(docs.records.get('v')?.value).toEqual({ list: [1] });
  });

  it('rejects bad keys and undefined values', () => {
    const store = createSyncStore(createMemoryDocStore(), { flushOnHide: false });
    expect(() => store.set('a/b', 1)).toThrow(TypeError);
    expect(() => store.set('__x__', 1)).toThrow(TypeError);
    expect(() => store.set('ok', undefined)).toThrow(TypeError);
    expect(() => assertKey('settings.theme')).not.toThrow();
  });

  it('stores deletes as tombstones', async () => {
    const { docs } = spyStore();
    const store = createSyncStore(docs, { flushOnHide: false });
    store.set('a', 1);
    await store.flush();
    store.delete('a');
    await store.flush();
    expect(docs.records.get('a')).toMatchObject({ deleted: true, value: null });
  });
});

describe('errors and quota', () => {
  it('retries after a failed write and keeps the change', async () => {
    const docs = createMemoryDocStore();
    const original = docs.writeMany;
    let fail = true;
    docs.writeMany = vi.fn(async (entries) => {
      if (fail) {
        fail = false;
        throw Object.assign(new Error('offline'), { code: 'unavailable' });
      }
      return original(entries);
    });
    const onError = vi.fn();
    const store = createSyncStore(docs, { debounceMs: 10, flushOnHide: false, onError });
    store.set('a', 1);
    await vi.advanceTimersByTimeAsync(10);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(store.status.status).toBe('error');
    expect(store.status.pending).toBe(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(docs.records.get('a')?.value).toBe(1);
    expect(store.status.status).toBe('idle');
  });

  it('pauses until the next quota reset on resource-exhausted', async () => {
    const docs = createMemoryDocStore();
    const writeMany = vi.fn(async () => {
      throw Object.assign(new Error('quota'), { code: 'resource-exhausted' });
    });
    docs.writeMany = writeMany;
    const store = createSyncStore(docs, { debounceMs: 10, flushOnHide: false });
    store.set('a', 1);
    await vi.advanceTimersByTimeAsync(10);
    expect(store.status.status).toBe('paused');
    expect(store.status.pausedUntil).toBe(Date.parse('2026-12-11T08:00:00Z'));
    store.set('b', 2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(writeMany).toHaveBeenCalledTimes(1);
    // The app keeps working from the local copy.
    expect(await store.get('b')).toBe(2);
  });

  it('computes the next reset at 08:00 UTC', () => {
    expect(nextQuotaReset(Date.parse('2026-12-10T07:59:00Z'))).toBe(Date.parse('2026-12-10T08:00:00Z'));
    expect(nextQuotaReset(Date.parse('2026-12-10T08:00:00Z'))).toBe(Date.parse('2026-12-11T08:00:00Z'));
  });
});

describe('subscribe', () => {
  it('fires for local changes and remote watch updates', async () => {
    const docs = createMemoryDocStore();
    const store = createSyncStore(docs, { flushOnHide: false });
    const seen: unknown[] = [];
    const off = store.subscribe('a', (v) => seen.push(v));
    store.set('a', 1);
    await store.flush();
    await docs.writeMany([['a', { value: 99, updatedAt: Date.now() + 10_000 }]]);
    off();
    await docs.writeMany([['a', { value: 100, updatedAt: Date.now() + 20_000 }]]);
    expect(seen).toEqual([1, 1, 99]);
  });
});

describe('export and import', () => {
  it('round-trips through export and merge import', async () => {
    const a = createSyncStore(createMemoryDocStore(), { flushOnHide: false });
    a.set('one', 1);
    a.set('two', { x: 2 });
    a.delete('gone');
    const file = await a.export();
    expect(file.format).toBe('oriz-sync');
    expect(Object.keys(file.entries)).toEqual(['gone', 'one', 'two']);

    const target = createMemoryDocStore();
    const b = createSyncStore(target, { flushOnHide: false });
    const result = await b.import(JSON.stringify(file));
    expect(result).toEqual({ written: 3, skipped: 0 });
    expect(await b.get('two')).toEqual({ x: 2 });
    expect(await b.get('gone')).toBeUndefined();
  });

  it('merge keeps the newer updatedAt per key', async () => {
    const docs = createMemoryDocStore(
      new Map<string, SyncRecord>([
        ['newer-local', { value: 'local', updatedAt: 500 }],
        ['older-local', { value: 'local', updatedAt: 100 }],
      ]),
    );
    const store = createSyncStore(docs, { flushOnHide: false });
    const result = await store.import({
      format: 'oriz-sync',
      version: 1,
      exportedAt: '2026-12-01T00:00:00.000Z',
      entries: {
        'newer-local': { value: 'backup', updatedAt: 200 },
        'older-local': { value: 'backup', updatedAt: 300 },
        added: { value: 'backup', updatedAt: 1 },
      },
    });
    expect(result).toEqual({ written: 2, skipped: 1 });
    expect(docs.records.get('newer-local')?.value).toBe('local');
    expect(docs.records.get('older-local')?.value).toBe('backup');
    expect(docs.records.get('added')?.value).toBe('backup');
  });

  it('a newer tombstone in the backup removes a value', async () => {
    const docs = createMemoryDocStore(new Map([['a', { value: 1, updatedAt: 100 }]]));
    const store = createSyncStore(docs, { flushOnHide: false });
    await store.import({
      format: 'oriz-sync',
      version: 1,
      entries: { a: { value: null, updatedAt: 200, deleted: true } },
    });
    expect(await store.get('a')).toBeUndefined();
  });

  it('replace mode makes the store equal to the file', async () => {
    const docs = createMemoryDocStore(
      new Map<string, SyncRecord>([
        ['keep', { value: 'new', updatedAt: Date.now() + 1000 }],
        ['drop', { value: 'x', updatedAt: 1 }],
      ]),
    );
    const store = createSyncStore(docs, { flushOnHide: false });
    await store.import(
      { format: 'oriz-sync', version: 1, entries: { keep: { value: 'old', updatedAt: 1 } } },
      { mode: 'replace' },
    );
    expect(await store.get('keep')).toBe('old');
    expect(await store.get('drop')).toBeUndefined();
  });

  it('rejects files that are not oriz-sync exports', () => {
    expect(() => parseSyncExport('{nope')).toThrow(SyncFormatError);
    expect(() => parseSyncExport({ format: 'other', version: 1, entries: {} })).toThrow(SyncFormatError);
    expect(() =>
      parseSyncExport({ format: 'oriz-sync', version: 1, entries: { 'a/b': { value: 1, updatedAt: 1 } } }),
    ).toThrow(SyncFormatError);
    expect(() => parseSyncExport({ format: 'oriz-sync', version: 1, entries: { a: { value: 1 } } })).toThrow(
      SyncFormatError,
    );
  });
});

describe('dispose', () => {
  it('flushes pending changes and stops timers', async () => {
    const { docs, writeMany } = spyStore();
    const store = createSyncStore(docs, { flushOnHide: false });
    store.set('a', 1);
    await store.dispose();
    expect(writeMany).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
