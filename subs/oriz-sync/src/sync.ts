// Firestore Spark sync for one app inside the signed-in user's document `users/{uid}`.
// Firebase code is loaded with a dynamic import, so pages that never sync ship none of it.

import type { FirebaseApp } from 'firebase/app';
import type * as FirestoreModule from 'firebase/firestore';

type Fs = typeof FirestoreModule;
type Firestore = FirestoreModule.Firestore;

/** The data of one app: a flat object whose top-level keys are written one by one. */
export type AppData = Record<string, unknown>;

export type SyncCache = 'persistent' | 'memory';

/** `synced`: nothing waiting. `saving`: local changes not yet confirmed. `offline`: no network. */
export type SyncState = 'synced' | 'saving' | 'offline' | 'paused-quota' | 'error';

export interface SyncStatusInfo {
  state: SyncState;
  /** Top-level keys changed locally and not yet confirmed by the server. */
  pendingKeys: number;
  /** Set while writes are paused after a daily quota error (ms since the epoch). */
  pausedUntil?: number;
  error?: unknown;
  /** Which Firestore cache is in use, once it is known. */
  cache?: SyncCache;
}

export interface SyncSnapshot<T extends AppData = AppData> {
  data: T;
  /** False until the user document exists on the server or in the cache. */
  exists: boolean;
  /** True while local changes are not yet confirmed by the server. */
  hasPendingWrites: boolean;
  /** True when the data came from the local cache, not a fresh server answer. */
  fromCache: boolean;
}

export type SyncStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface CreateSyncOptions {
  app: FirebaseApp;
  uid: string;
  /** Field name under `apps` in `users/{uid}`. Letters, digits, `_` and `-`, at most 64 characters. */
  appId: string;
  /** Wait this long after the last `set()` before writing. Default 1500 ms. */
  debounceMs?: number;
  /** Write at the latest this long after the first unsaved change, even while typing goes on. Default 10000 ms. */
  maxWaitMs?: number;
  /**
   * `auto` (default) checks that IndexedDB can store data before it asks Firestore for the persistent cache.
   * `persistent` skips that check. `memory` never uses IndexedDB.
   */
  persistence?: 'auto' | 'persistent' | 'memory';
  /** Where unsaved changes are kept between reloads. Default `localStorage`; `null` turns it off. */
  storage?: SyncStorage | null;
  /** Called for every failed read or write. The status also changes. */
  onError?: (error: unknown) => void;
  now?: () => number;
}

export interface Sync<T extends AppData = AppData> {
  readonly uid: string;
  readonly appId: string;
  /** Resolves when Firestore is loaded and initialised. Rejects when `firebase/firestore` cannot load. */
  readonly ready: Promise<void>;
  /** This app's data: the server or cache copy with local unsaved changes on top. */
  get(): Promise<T>;
  /** Live updates of this app's data (onSnapshot with metadata changes). Returns the unsubscribe function. */
  subscribe(listener: (snapshot: SyncSnapshot<T>) => void): () => void;
  /** Shallow merge into this app's data. A key set to `undefined` is deleted. Writes after the debounce. */
  set(partial: Partial<T>): void;
  /** Writes every waiting change now. Rejects when the write fails. Resolves at once while paused. */
  flush(): Promise<void>;
  readonly status: SyncStatusInfo;
  onStatus(listener: (info: SyncStatusInfo) => void): () => void;
  /** Flushes, then stops listeners and timers. The shared Firestore instance stays open. */
  dispose(): Promise<void>;
}

/** Firestore documents are limited to 1 MiB. Stay below that with room for field names and metadata. */
export const MAX_DOC_BYTES = 900_000;

const APP_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const RETRY_BASE_MS = 2000;
const RETRY_MAX_MS = 60_000;
const QUOTA_RECHECK_MS = 3_600_000;
const NO_RETRY_CODES = new Set(['permission-denied', 'invalid-argument', 'unauthenticated']);

/** Firestore reports a used-up daily quota as `resource-exhausted`. */
export function isQuotaError(error: unknown): boolean {
  if (!isObject(error)) return false;
  return error.code === 'resource-exhausted' || error.code === 'firestore/resource-exhausted';
}

/** True for errors raised when IndexedDB persistence fails (full disk, Safari private mode, broken store). */
export function isPersistenceError(error: unknown): boolean {
  if (!isObject(error)) return false;
  const name = typeof error.name === 'string' ? error.name : '';
  const message = typeof error.message === 'string' ? error.message : '';
  return /QuotaExceeded/i.test(name) || /indexeddb|quotaexceeded|persistence|IndexedDbTransactionError/i.test(message);
}

/** Next 00:00 UTC after `now`. */
export function nextUtcMidnight(now: number): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

/**
 * Checks that IndexedDB can open a database and commit a small write within 3 seconds.
 * A full disk (QuotaExceededError) or Safari private mode fails here, before Firestore starts.
 */
export async function canPersist(): Promise<boolean> {
  const idb = globalThis.indexedDB;
  if (!idb) return false;
  try {
    const estimate = await globalThis.navigator?.storage?.estimate?.();
    if (estimate?.quota !== undefined && estimate.usage !== undefined && estimate.quota - estimate.usage < 5_000_000) {
      return false;
    }
  } catch {
    // estimate() is missing or blocked in some browsers; the write probe below still decides.
  }
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const done = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), 3000);
    let request: IDBOpenDBRequest;
    try {
      request = idb.open('oriz-sync-probe', 1);
    } catch {
      done(false);
      return;
    }
    request.onupgradeneeded = () => {
      request.result.createObjectStore('probe');
    };
    request.onerror = () => done(false);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction('probe', 'readwrite');
        tx.objectStore('probe').put(1, 'probe');
        tx.oncomplete = () => {
          db.close();
          done(true);
        };
        tx.onerror = () => {
          db.close();
          done(false);
        };
        tx.onabort = () => {
          db.close();
          done(false);
        };
      } catch {
        db.close();
        done(false);
      }
    };
  });
}

// One Firestore instance per Firebase app, shared by every createSync() call for that app.
interface DbHolder {
  fs: Fs;
  db: Firestore;
  cache: SyncCache;
  /** True once the memory cache is in use. The persistent cache is never tried again (no retry loop). */
  fellBack: boolean;
  fallback?: Promise<void>;
  onReset: Set<() => void>;
}

const holders = new WeakMap<FirebaseApp, Promise<DbHolder>>();

function isAlreadyInitialized(error: unknown): boolean {
  return isObject(error) && typeof error.message === 'string' && /already been (called|started)/i.test(error.message);
}

function initMemory(fs: Fs, app: FirebaseApp): Firestore {
  try {
    return fs.initializeFirestore(app, { localCache: fs.memoryLocalCache() });
  } catch (error) {
    if (isAlreadyInitialized(error)) return fs.getFirestore(app);
    throw error;
  }
}

async function openDb(app: FirebaseApp, persistence: 'auto' | 'persistent' | 'memory'): Promise<DbHolder> {
  const fs = await import('firebase/firestore');
  const wantPersistent = persistence === 'persistent' || (persistence === 'auto' && (await canPersist()));
  if (wantPersistent) {
    try {
      const db = fs.initializeFirestore(app, {
        localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
      });
      return { fs, db, cache: 'persistent', fellBack: false, onReset: new Set() };
    } catch (error) {
      // The app set up Firestore itself; use its instance as it is.
      if (isAlreadyInitialized(error)) {
        return { fs, db: fs.getFirestore(app), cache: 'persistent', fellBack: true, onReset: new Set() };
      }
      // Persistent cache refused: use the memory cache once (firebase-js-sdk #10762).
    }
  }
  return { fs, db: initMemory(fs, app), cache: 'memory', fellBack: true, onReset: new Set() };
}

function getHolder(app: FirebaseApp, persistence: 'auto' | 'persistent' | 'memory'): Promise<DbHolder> {
  let holder = holders.get(app);
  if (!holder) {
    holder = openDb(app, persistence);
    holders.set(app, holder);
    // A failed import must not stay cached; the next createSync() may try again.
    holder.catch(() => holders.delete(app));
  }
  return holder;
}

/** Switches a persistent instance to the memory cache. Runs at most once per Firebase app. */
function fallBackToMemory(holder: DbHolder, app: FirebaseApp): Promise<void> {
  if (holder.fellBack) return holder.fallback ?? Promise.resolve();
  holder.fellBack = true;
  holder.fallback = (async () => {
    try {
      await holder.fs.terminate(holder.db);
    } catch {
      // The broken instance may fail to shut down cleanly; the new memory instance replaces it either way.
    }
    holder.db = initMemory(holder.fs, app);
    holder.cache = 'memory';
    for (const listener of holder.onReset) listener();
  })();
  return holder.fallback;
}

const DELETE = Symbol('delete');
type Pending = unknown | typeof DELETE;

interface LocalCopy {
  v: 1;
  pausedUntil?: number;
  /** Unconfirmed top-level keys. `{ d: 1 }` marks a delete, `{ v: value }` a value. */
  entries: Record<string, { v: unknown } | { d: 1 }>;
}

function defaultStorage(): SyncStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Accessing localStorage throws when site data is blocked.
    return null;
  }
}

function byteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value) ?? '').length;
}

export function createSync<T extends AppData = AppData>(options: CreateSyncOptions): Sync<T> {
  const { app, uid, appId } = options;
  if (typeof uid !== 'string' || uid.length === 0 || uid.length > 128 || uid.includes('/')) {
    throw new TypeError('createSync: uid must be a non-empty Firebase uid.');
  }
  if (!APP_ID_PATTERN.test(appId)) {
    throw new TypeError(`createSync: invalid appId ${JSON.stringify(appId)} (use letters, digits, _ or -).`);
  }
  const debounceMs = options.debounceMs ?? 1500;
  const maxWaitMs = Math.max(options.maxWaitMs ?? 10_000, debounceMs);
  const now = options.now ?? Date.now;
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const storageKey = `oriz-sync:${uid}:${appId}`;

  let holder: DbHolder | undefined;
  let remote: AppData = {};
  let otherAppsBytes = 0;
  let exists = false;
  let meta = { hasPendingWrites: false, fromCache: true };
  let received = false;

  /** Every change not yet confirmed by the server, with a version per key. */
  const unsynced = new Map<string, { value: Pending; version: number }>();
  /** Keys changed since the last write was sent. */
  const dirty = new Set<string>();
  const subscribers = new Set<(snapshot: SyncSnapshot<T>) => void>();
  const statusListeners = new Set<(info: SyncStatusInfo) => void>();
  const inflight = new Set<Promise<void>>();

  let version = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let firstDirtyAt: number | undefined;
  let pausedUntil: number | undefined;
  let resumedFromPause = false;
  let lastError: unknown;
  let retries = 0;
  let disposed = false;
  let unlisten: (() => void) | undefined;
  let lastStatusKey = '';

  // Restore changes that were not confirmed before the last reload (for example during a quota pause).
  const saved = readLocal();
  if (saved) {
    for (const [key, entry] of Object.entries(saved.entries)) {
      version += 1;
      unsynced.set(key, { value: 'd' in entry ? DELETE : entry.v, version });
      dirty.add(key);
    }
    if (saved.pausedUntil !== undefined && saved.pausedUntil > now()) pausedUntil = saved.pausedUntil;
  }

  const ready = getHolder(app, options.persistence ?? 'auto').then((h) => {
    holder = h;
    h.onReset.add(onReset);
    emitStatus();
    if (subscribers.size > 0) listen();
    if (dirty.size > 0) schedule();
  });
  // Callers see the failure through `ready`, `get()` and the status; do not leave it unhandled here.
  ready.catch((error: unknown) => {
    lastError = error;
    options.onError?.(error);
    emitStatus();
  });

  function readLocal(): LocalCopy | undefined {
    if (!storage) return undefined;
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as unknown;
      if (!isObject(parsed) || parsed.v !== 1 || !isObject(parsed.entries)) return undefined;
      return parsed as unknown as LocalCopy;
    } catch (error) {
      options.onError?.(error);
      return undefined;
    }
  }

  function writeLocal(): void {
    if (!storage) return;
    try {
      if (unsynced.size === 0 && pausedUntil === undefined) {
        storage.removeItem(storageKey);
        return;
      }
      const entries: LocalCopy['entries'] = {};
      for (const [key, { value }] of unsynced) entries[key] = value === DELETE ? { d: 1 } : { v: value };
      const copy: LocalCopy = { v: 1, entries };
      if (pausedUntil !== undefined) copy.pausedUntil = pausedUntil;
      storage.setItem(storageKey, JSON.stringify(copy));
    } catch (error) {
      // A full localStorage only loses the reload safety net; Firestore still has the change.
      options.onError?.(error);
    }
  }

  function view(): T {
    const out: AppData = { ...remote };
    for (const [key, { value }] of unsynced) {
      if (value === DELETE) delete out[key];
      else out[key] = value;
    }
    return out as T;
  }

  function isOffline(): boolean {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  }

  function info(): SyncStatusInfo {
    let state: SyncState;
    if (pausedUntil !== undefined) state = 'paused-quota';
    else if (lastError !== undefined) state = 'error';
    else if (isOffline()) state = 'offline';
    else if (unsynced.size > 0 || inflight.size > 0) state = 'saving';
    else state = 'synced';
    const out: SyncStatusInfo = { state, pendingKeys: unsynced.size };
    if (pausedUntil !== undefined) out.pausedUntil = pausedUntil;
    if (lastError !== undefined) out.error = lastError;
    if (holder) out.cache = holder.cache;
    return out;
  }

  function emitStatus(): void {
    const snapshot = info();
    const key = `${snapshot.state}|${snapshot.pendingKeys}|${snapshot.pausedUntil ?? ''}|${snapshot.cache ?? ''}`;
    if (key === lastStatusKey) return;
    lastStatusKey = key;
    for (const listener of statusListeners) listener(snapshot);
  }

  function notify(): void {
    if (subscribers.size === 0) return;
    const snapshot: SyncSnapshot<T> = {
      data: view(),
      exists,
      hasPendingWrites: meta.hasPendingWrites || unsynced.size > 0,
      fromCache: meta.fromCache,
    };
    for (const listener of subscribers) listener(snapshot);
  }

  function arm(ms: number): void {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(onTimer, Math.max(0, ms));
  }

  function onTimer(): void {
    timer = undefined;
    if (pausedUntil !== undefined && now() >= pausedUntil) {
      pausedUntil = undefined;
      resumedFromPause = true;
      writeLocal();
    }
    // The timer has no caller to reject to; errors go to onError and the status.
    flush().catch(() => undefined);
  }

  function schedule(): void {
    if (disposed || dirty.size === 0 || !holder) return;
    if (pausedUntil !== undefined) {
      if (timer === undefined) arm(pausedUntil - now());
      return;
    }
    const t = now();
    firstDirtyAt ??= t;
    arm(Math.min(debounceMs, firstDirtyAt + maxWaitMs - t));
  }

  function docRef(h: DbHolder): FirestoreModule.DocumentReference {
    return h.fs.doc(h.db, 'users', uid);
  }

  function applySnapshot(snap: FirestoreModule.DocumentSnapshot): void {
    received = true;
    exists = snap.exists();
    const data = snap.data();
    const apps = isObject(data?.apps) ? data.apps : {};
    const mine = apps[appId];
    remote = isObject(mine) ? { ...mine } : {};
    const others: Record<string, unknown> = { ...apps };
    delete others[appId];
    otherAppsBytes = byteLength(others);
  }

  function handleReadError(error: unknown): void {
    if (holder && isPersistenceError(error) && !holder.fellBack) {
      // The reset listener re-subscribes on the memory instance.
      fallBackToMemory(holder, app).catch((fallbackError: unknown) => {
        lastError = fallbackError;
        options.onError?.(fallbackError);
        emitStatus();
      });
      return;
    }
    lastError = error;
    options.onError?.(error);
    emitStatus();
  }

  function listen(): void {
    if (unlisten || disposed || !holder) return;
    const h = holder;
    unlisten = h.fs.onSnapshot(
      docRef(h),
      { includeMetadataChanges: true },
      (snap) => {
        applySnapshot(snap);
        meta = { hasPendingWrites: snap.metadata.hasPendingWrites, fromCache: snap.metadata.fromCache };
        notify();
        emitStatus();
      },
      (error) => {
        unlisten = undefined;
        handleReadError(error);
      },
    );
  }

  function onReset(): void {
    unlisten?.();
    unlisten = undefined;
    emitStatus();
    if (subscribers.size > 0) listen();
    if (dirty.size > 0) schedule();
  }

  async function flush(): Promise<void> {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    await ready;
    const h = holder;
    if (!h || dirty.size === 0) {
      await Promise.all(inflight);
      return;
    }
    if (pausedUntil !== undefined) {
      if (now() < pausedUntil) {
        schedule();
        return;
      }
      pausedUntil = undefined;
      resumedFromPause = true;
    }
    const batch: Array<[string, Pending, number]> = [];
    for (const key of dirty) {
      const entry = unsynced.get(key);
      if (entry) batch.push([key, entry.value, entry.version]);
    }
    dirty.clear();
    firstDirtyAt = undefined;

    const fields: Record<string, unknown> = {};
    const mergeFields: Array<string | FirestoreModule.FieldPath> = ['updatedAt'];
    for (const [key, value] of batch) {
      fields[key] = value === DELETE ? h.fs.deleteField() : value;
      mergeFields.push(new h.fs.FieldPath('apps', appId, key));
    }
    // mergeFields replaces exactly these top-level keys, so other keys and other apps stay as they are.
    const write = h.fs
      .setDoc(docRef(h), { apps: { [appId]: fields }, updatedAt: h.fs.serverTimestamp() }, { mergeFields })
      .then(
        () => {
          retries = 0;
          resumedFromPause = false;
          lastError = undefined;
          for (const [key, , sentVersion] of batch) {
            if (unsynced.get(key)?.version === sentVersion) unsynced.delete(key);
          }
          writeLocal();
        },
        (error: unknown) => {
          for (const [key, , sentVersion] of batch) {
            if (unsynced.get(key)?.version === sentVersion) dirty.add(key);
          }
          options.onError?.(error);
          if (isQuotaError(error)) {
            // Pause until 00:00 UTC. If the first write after a pause still fails, the quota has not reset
            // yet (Spark resets at midnight Pacific time), so check again every hour instead of a whole day.
            pausedUntil = resumedFromPause ? now() + QUOTA_RECHECK_MS : nextUtcMidnight(now());
            resumedFromPause = false;
            lastError = undefined;
            writeLocal();
            arm(pausedUntil - now());
          } else {
            lastError = error;
            const code = isObject(error) && typeof error.code === 'string' ? error.code : '';
            if (!NO_RETRY_CODES.has(code)) {
              arm(Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** retries));
              retries += 1;
            }
          }
          throw error;
        },
      );
    inflight.add(write);
    emitStatus();
    try {
      await write;
    } finally {
      inflight.delete(write);
      emitStatus();
      notify();
    }
    if (dirty.size > 0 && pausedUntil === undefined) schedule();
  }

  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') flush().catch(() => undefined);
  };
  const onPageHide = (): void => {
    flush().catch(() => undefined);
  };
  const onOnline = (): void => {
    emitStatus();
    if (dirty.size > 0 && pausedUntil === undefined) flush().catch(() => undefined);
  };
  const onOffline = (): void => emitStatus();
  const hasWindow = typeof window !== 'undefined' && typeof document !== 'undefined';
  if (hasWindow) {
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
  }

  return {
    uid,
    appId,
    ready,

    async get(): Promise<T> {
      await ready;
      const h = holder;
      if (!h) throw new Error('createSync: Firestore is not ready.');
      if (unlisten && received) return view();
      try {
        applySnapshot(await h.fs.getDoc(docRef(h)));
      } catch (error) {
        if (isPersistenceError(error) && !h.fellBack) {
          await fallBackToMemory(h, app);
          applySnapshot(await h.fs.getDoc(docRef(h)));
        } else if (isQuotaError(error)) {
          // Daily read quota used up: answer from what this tab knows.
          options.onError?.(error);
        } else {
          throw error;
        }
      }
      return view();
    },

    subscribe(listener: (snapshot: SyncSnapshot<T>) => void): () => void {
      subscribers.add(listener);
      if (received || unsynced.size > 0) {
        listener({
          data: view(),
          exists,
          hasPendingWrites: meta.hasPendingWrites || unsynced.size > 0,
          fromCache: meta.fromCache,
        });
      }
      listen();
      return () => {
        subscribers.delete(listener);
        if (subscribers.size === 0) {
          unlisten?.();
          unlisten = undefined;
        }
      };
    },

    set(partial: Partial<T>): void {
      if (disposed) throw new Error('createSync: set() after dispose().');
      if (!isObject(partial)) throw new TypeError('createSync: set() takes an object.');
      const changes: Array<[string, Pending]> = [];
      for (const [key, value] of Object.entries(partial)) {
        if (key.length === 0 || /^__.*__$/.test(key))
          throw new TypeError(`createSync: invalid key ${JSON.stringify(key)}.`);
        if (value === undefined) {
          changes.push([key, DELETE]);
          continue;
        }
        const json = JSON.stringify(value);
        if (json === undefined) throw new TypeError(`createSync: value of ${JSON.stringify(key)} is not JSON.`);
        // A JSON copy, so later changes by the caller do not leak into the pending write.
        changes.push([key, JSON.parse(json) as unknown]);
      }
      if (changes.length === 0) return;
      const next = { ...view() } as AppData;
      for (const [key, value] of changes) {
        if (value === DELETE) delete next[key];
        else next[key] = value;
      }
      const bytes = otherAppsBytes + byteLength(next);
      if (bytes > MAX_DOC_BYTES) {
        throw new RangeError(`createSync: user document would be about ${bytes} bytes; the limit is ${MAX_DOC_BYTES}.`);
      }
      for (const [key, value] of changes) {
        version += 1;
        unsynced.set(key, { value, version });
        dirty.add(key);
      }
      writeLocal();
      notify();
      emitStatus();
      schedule();
    },

    flush,

    get status(): SyncStatusInfo {
      return info();
    },

    onStatus(listener: (info: SyncStatusInfo) => void): () => void {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },

    async dispose(): Promise<void> {
      if (hasWindow) {
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', onPageHide);
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      }
      try {
        await flush();
      } finally {
        disposed = true;
        if (timer !== undefined) clearTimeout(timer);
        timer = undefined;
        unlisten?.();
        unlisten = undefined;
        subscribers.clear();
        holder?.onReset.delete(onReset);
      }
    },
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
