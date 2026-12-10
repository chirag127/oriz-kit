import { describe, expect, it, vi } from 'vitest';
import {
  CONSENT_KEY,
  createAiSettingsStore,
  hasAiConsent,
  localDay,
  moveBy,
  moveTo,
  parseSettings,
  readAiConsent,
  SETTINGS_KEY,
  type SettingsSync,
  SYNC_KEY,
  writeAiConsent,
} from '../src/store.js';

class MemoryStorage implements Storage {
  readonly #map = new Map<string, string>();
  get length() {
    return this.#map.size;
  }
  clear() {
    this.#map.clear();
  }
  getItem(key: string) {
    return this.#map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.#map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.#map.delete(key);
  }
  setItem(key: string, value: string) {
    this.#map.set(key, value);
  }
}

function fakeSync(initial?: unknown) {
  const values = new Map<string, unknown>(initial === undefined ? [] : [[SYNC_KEY, initial]]);
  const listeners = new Set<(v: unknown) => void>();
  const sync: SettingsSync & { push(v: unknown): void; values: Map<string, unknown> } = {
    values,
    get: async <T>(key: string) => values.get(key) as T | undefined,
    set: (key, value) => values.set(key, value),
    subscribe: (_key, listener) => {
      listeners.add(listener as (v: unknown) => void);
      return () => listeners.delete(listener as (v: unknown) => void);
    },
    push(v) {
      values.set(SYNC_KEY, v);
      for (const l of listeners) l(v);
    },
  };
  return sync;
}

describe('parseSettings', () => {
  it('drops unknown providers and wrong types, and fills the full order', () => {
    const s = parseSettings({
      order: ['groq', 'nope'],
      enabled: { groq: true, nope: true, gemini: 'yes' },
      keys: { groq: 'k', pollinations: 'x', gemini: '' },
      models: { groq: 'm' },
      customUrl: 5,
    });
    expect(s.order[0]).toBe('groq');
    expect(s.order).toHaveLength(12);
    expect(s.enabled).toEqual({ groq: true });
    expect(s.keys).toEqual({ groq: 'k' });
    expect(s.models).toEqual({ groq: 'm' });
    expect(s.customUrl).toBe('');
    expect(parseSettings('junk').updatedAt).toBe(0);
  });
});

describe('createAiSettingsStore', () => {
  it('stores keys in plain localStorage and notifies listeners', () => {
    const storage = new MemoryStorage();
    const store = createAiSettingsStore({ storage, now: () => 1000 });
    const seen = vi.fn();
    store.subscribe(seen);
    store.update({ keys: { gemini: 'g-key' } });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(JSON.parse(storage.getItem(SETTINGS_KEY) ?? '{}').keys).toEqual({ gemini: 'g-key' });
    expect(createAiSettingsStore({ storage }).get().keys.gemini).toBe('g-key');
  });

  it('reset clears keys, order and usage', () => {
    const storage = new MemoryStorage();
    const store = createAiSettingsStore({ storage });
    store.update({ keys: { groq: 'k' }, order: ['groq'] });
    store.recordUsage('groq');
    store.reset();
    expect(store.get().keys).toEqual({});
    expect(store.get().order[0]).toBe('pollinations');
    expect(store.usageOn()).toEqual({});
  });

  it('counts answers per provider per local day', () => {
    let t = new Date(2026, 11, 11, 10).getTime();
    const store = createAiSettingsStore({ storage: new MemoryStorage(), now: () => t });
    store.recordUsage('pollinations');
    store.recordUsage('pollinations');
    store.recordUsage('gemini');
    expect(store.usageOn()).toEqual({ pollinations: 2, gemini: 1 });
    t = new Date(2026, 11, 12, 10).getTime();
    expect(store.usageOn()).toEqual({});
    expect(store.usageOn(localDay(new Date(2026, 11, 11).getTime()))).toEqual({ pollinations: 2, gemini: 1 });
  });

  it('sync: a newer remote copy wins, a newer local copy is pushed', async () => {
    const store = createAiSettingsStore({ storage: new MemoryStorage(), now: () => 100 });
    const remote = fakeSync({ keys: { cohere: 'remote' }, updatedAt: 500 });
    const stop = store.connectSync(remote);
    await vi.waitFor(() => expect(store.get().keys).toEqual({ cohere: 'remote' }));
    remote.push({ keys: { cohere: 'newer' }, updatedAt: 900 });
    expect(store.get().keys).toEqual({ cohere: 'newer' });
    remote.push({ keys: { cohere: 'old' }, updatedAt: 10 });
    expect(store.get().keys).toEqual({ cohere: 'newer' });
    store.update({ keys: { cohere: 'local' } });
    expect((remote.values.get(SYNC_KEY) as { keys: unknown }).keys).toEqual({ cohere: 'local' });
    stop();

    const local = createAiSettingsStore({ storage: new MemoryStorage(), now: () => 2000 });
    local.update({ keys: { groq: 'mine' } });
    const empty = fakeSync();
    local.connectSync(empty);
    await vi.waitFor(() => expect((empty.values.get(SYNC_KEY) as { keys: unknown }).keys).toEqual({ groq: 'mine' }));
  });
});

describe('consent', () => {
  it('is stored once per device with a version', () => {
    const storage = new MemoryStorage();
    expect(readAiConsent(storage)).toBeUndefined();
    writeAiConsent(true, storage, 42);
    expect(readAiConsent(storage)).toEqual({ granted: true, at: 42, version: 1 });
    expect(hasAiConsent(storage)).toBe(true);
    storage.setItem(CONSENT_KEY, JSON.stringify({ granted: true, version: 0 }));
    expect(readAiConsent(storage)).toBeUndefined();
  });
});

describe('order helpers', () => {
  const order = ['pollinations', 'chrome-ai', 'puter', 'gemini'] as const;
  it('moveBy skips hidden rows', () => {
    const visible = new Set(['pollinations', 'chrome-ai', 'gemini'] as const);
    expect(moveBy([...order], 'gemini', -1, visible)).toEqual(['pollinations', 'gemini', 'puter', 'chrome-ai']);
    expect(moveBy([...order], 'pollinations', -1, visible)).toEqual([...order]);
  });
  it('moveTo places the dragged row at the target', () => {
    expect(moveTo([...order], 'gemini', 'pollinations')).toEqual(['gemini', 'pollinations', 'chrome-ai', 'puter']);
    expect(moveTo([...order], 'pollinations', 'puter')).toEqual(['chrome-ai', 'puter', 'pollinations', 'gemini']);
  });
});
