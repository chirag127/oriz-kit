import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import { describe, expect, it, vi } from 'vitest';
import {
  createFirestoreDocStore,
  createFirestoreSyncStore,
  FIRESTORE_BATCH_LIMIT,
  type FirestoreSdk,
  initPersistentFirestore,
  isStorageQuotaError,
} from '../src/firestore.js';

interface Ref {
  path: string;
}
type Observer = { next?: (snap: unknown) => void; error?: (err: unknown) => void };

/** In-memory stand-in for the parts of firebase/firestore the adapter uses. No network, no IndexedDB. */
function fakeSdk() {
  const data = new Map<string, Record<string, unknown>>();
  const observers = new Map<string, Set<Observer>>();
  const commits: number[] = [];
  const snap = (path: string) => ({
    id: path.split('/').at(-1) ?? '',
    exists: () => data.has(path),
    data: () => data.get(path),
  });
  const sdk = {
    initializeFirestore: vi.fn((_app: unknown, settings: unknown) => ({ settings }) as unknown as Firestore),
    getFirestore: vi.fn(() => ({ existing: true }) as unknown as Firestore),
    persistentLocalCache: vi.fn((settings: unknown) => ({ kind: 'persistent', settings })),
    persistentMultipleTabManager: vi.fn(() => ({ kind: 'multi-tab' })),
    memoryLocalCache: vi.fn(() => ({ kind: 'memory' })),
    collection: vi.fn((_db: unknown, ...segments: string[]): Ref => ({ path: segments.join('/') })),
    doc: vi.fn((_db: unknown, ...segments: string[]): Ref => ({ path: segments.join('/') })),
    getDoc: vi.fn(async (ref: Ref) => snap(ref.path)),
    getDocs: vi.fn(async (ref: Ref) => ({
      docs: [...data.keys()]
        .filter((p) => p.startsWith(`${ref.path}/`) && !p.slice(ref.path.length + 1).includes('/'))
        .map(snap),
    })),
    writeBatch: vi.fn(() => {
      const ops: Array<[Ref, Record<string, unknown>]> = [];
      return {
        set(ref: Ref, value: Record<string, unknown>) {
          ops.push([ref, value]);
        },
        async commit() {
          commits.push(ops.length);
          for (const [ref, value] of ops) {
            data.set(ref.path, value);
            for (const o of observers.get(ref.path) ?? []) o.next?.(snap(ref.path));
          }
        },
      };
    }),
    onSnapshot: vi.fn((ref: Ref, observer: Observer) => {
      let set = observers.get(ref.path);
      if (!set) {
        set = new Set();
        observers.set(ref.path, set);
      }
      set.add(observer);
      return () => set.delete(observer);
    }),
  };
  return { sdk: sdk as unknown as FirestoreSdk, raw: sdk, data, observers, commits };
}

const app = { name: '[DEFAULT]' } as unknown as FirebaseApp;
const db = {} as unknown as Firestore;

describe('initPersistentFirestore', () => {
  it('uses the persistent multi-tab cache', () => {
    const { sdk, raw } = fakeSdk();
    initPersistentFirestore(app, { sdk, cacheSizeBytes: 10_000_000 });
    expect(raw.persistentMultipleTabManager).toHaveBeenCalled();
    expect(raw.persistentLocalCache).toHaveBeenCalledWith({
      tabManager: { kind: 'multi-tab' },
      cacheSizeBytes: 10_000_000,
    });
    expect(raw.initializeFirestore.mock.calls[0]?.[1]).toEqual({
      localCache: { kind: 'persistent', settings: { tabManager: { kind: 'multi-tab' }, cacheSizeBytes: 10_000_000 } },
    });
  });

  it('returns the existing instance when Firestore is already started', () => {
    const { sdk, raw } = fakeSdk();
    raw.initializeFirestore.mockImplementationOnce(() => {
      throw new Error('initializeFirestore() has already been called with different options.');
    });
    expect(initPersistentFirestore(app, { sdk })).toEqual({ existing: true });
  });

  it('falls back to the memory cache when IndexedDB fails', () => {
    const { sdk, raw } = fakeSdk();
    const onCacheFallback = vi.fn();
    raw.initializeFirestore.mockImplementationOnce(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    initPersistentFirestore(app, { sdk, onCacheFallback });
    expect(onCacheFallback).toHaveBeenCalledTimes(1);
    expect(raw.initializeFirestore.mock.calls[1]?.[1]).toEqual({ localCache: { kind: 'memory' } });
  });
});

describe('createFirestoreDocStore', () => {
  it('writes under users/{uid}/{namespace}/{key}', async () => {
    const fake = fakeSdk();
    const docs = createFirestoreDocStore(db, 'uid123', { sdk: fake.sdk, namespace: 'portfolio' });
    await docs.writeMany([
      ['a', { value: { n: 1 }, updatedAt: 10 }],
      ['b', { value: null, updatedAt: 11, deleted: true }],
    ]);
    expect(fake.data.get('users/uid123/portfolio/a')).toEqual({ value: { n: 1 }, updatedAt: 10 });
    expect(fake.data.get('users/uid123/portfolio/b')).toEqual({ value: null, updatedAt: 11, deleted: true });
    expect(await docs.read('a')).toEqual({ value: { n: 1 }, updatedAt: 10 });
    expect(await docs.read('missing')).toBeUndefined();
    const all = await docs.list();
    expect([...all.keys()].sort()).toEqual(['a', 'b']);
  });

  it('splits writes into batches of at most 500', async () => {
    const fake = fakeSdk();
    const docs = createFirestoreDocStore(db, 'u', { sdk: fake.sdk });
    const entries = Array.from({ length: 1201 }, (_, i) => [`k${i}`, { value: i, updatedAt: i }] as const);
    await docs.writeMany(entries);
    expect(fake.commits).toEqual([FIRESTORE_BATCH_LIMIT, FIRESTORE_BATCH_LIMIT, 201]);
  });

  it('rejects uids and namespaces that would escape the user path', () => {
    const fake = fakeSdk();
    expect(() => createFirestoreDocStore(db, 'a/b', { sdk: fake.sdk })).toThrow(TypeError);
    expect(() => createFirestoreDocStore(db, 'u', { sdk: fake.sdk, namespace: '..' })).toThrow(TypeError);
  });

  it('skips malformed remote documents in list and reports them', async () => {
    const fake = fakeSdk();
    fake.data.set('users/u/items/bad', { nope: true });
    fake.data.set('users/u/items/good', { value: 1, updatedAt: 1 });
    const onError = vi.fn();
    const docs = createFirestoreDocStore(db, 'u', { sdk: fake.sdk, onError });
    const all = await docs.list();
    expect([...all.keys()]).toEqual(['good']);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('stops the listener on a storage quota error', () => {
    const fake = fakeSdk();
    const docs = createFirestoreDocStore(db, 'u', { sdk: fake.sdk, onError: () => undefined });
    const listener = vi.fn();
    docs.watch?.('a', listener);
    const observer = [...(fake.observers.get('users/u/items/a') ?? [])][0];
    observer?.error?.(new DOMException('full', 'QuotaExceededError'));
    expect(fake.observers.get('users/u/items/a')?.size).toBe(0);
  });
});

describe('createFirestoreSyncStore', () => {
  it('debounces writes into Firestore', async () => {
    vi.useFakeTimers();
    try {
      const fake = fakeSdk();
      const store = createFirestoreSyncStore({ app, uid: 'u1', sdk: fake.sdk, debounceMs: 500, flushOnHide: false });
      store.set('settings', { theme: 'dark' });
      store.set('settings', { theme: 'light' });
      await vi.advanceTimersByTimeAsync(500);
      expect(fake.commits).toEqual([1]);
      expect(fake.data.get('users/u1/items/settings')?.value).toEqual({ theme: 'light' });
      await store.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('needs db or app', () => {
    expect(() => createFirestoreSyncStore({ uid: 'u' })).toThrow(TypeError);
  });
});

describe('isStorageQuotaError', () => {
  it('detects QuotaExceededError by name or message', () => {
    expect(isStorageQuotaError({ name: 'QuotaExceededError' })).toBe(true);
    expect(isStorageQuotaError(new Error('IndexedDB: QuotaExceededError'))).toBe(true);
    expect(isStorageQuotaError(new Error('other'))).toBe(false);
  });
});
