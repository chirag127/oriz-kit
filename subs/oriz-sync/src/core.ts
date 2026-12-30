// Backend-neutral sync store: debounced writes, tombstones, export and import.
// It imports no Firebase code, so pages that only read exports or show backups stay small.

/** One stored value. `updatedAt` is milliseconds since the epoch; the newer record always wins. */
export interface SyncRecord<T = unknown> {
  value: T | null;
  updatedAt: number;
  /** Set on a delete. Kept as a tombstone so an older copy (another device, an old backup) cannot bring it back. */
  deleted?: true;
}

export const SYNC_EXPORT_FORMAT = 'oriz-sync';
export const SYNC_EXPORT_VERSION = 1;

/** The JSON file written by `export()`, read by `import()` and stored as the Google Drive backup. */
export interface SyncExport {
  format: typeof SYNC_EXPORT_FORMAT;
  version: typeof SYNC_EXPORT_VERSION;
  exportedAt: string;
  entries: Record<string, SyncRecord>;
}

/** Storage behind a sync store. `createFirestoreDocStore` (in `@chirag127/oriz-sync/firestore`) is the real one. */
export interface DocStore {
  read(key: string): Promise<SyncRecord | undefined>;
  writeMany(entries: ReadonlyArray<readonly [string, SyncRecord]>): Promise<void>;
  list(): Promise<Map<string, SyncRecord>>;
  watch?(key: string, listener: (record: SyncRecord | undefined) => void): () => void;
}

export type SyncStatus = 'idle' | 'pending' | 'saving' | 'paused' | 'error';

export interface SyncStatusInfo {
  status: SyncStatus;
  /** Values changed locally and not yet handed to the backend. */
  pending: number;
  /** Set while sync is paused after a daily quota error. The app keeps working from the local copy. */
  pausedUntil?: number;
  error?: unknown;
}

export interface SyncStoreOptions {
  /** Wait this long after the last change before writing. Default 1000 ms. */
  debounceMs?: number;
  /** Write at the latest this long after the first unsaved change. Default 5000 ms. */
  maxWaitMs?: number;
  /** Flush when the tab is hidden or closed. Default true (only where `document` exists). */
  flushOnHide?: boolean;
  /** Called for every failed write. The status also changes to `error` or `paused`. */
  onError?: (error: unknown) => void;
  now?: () => number;
}

export interface ImportResult {
  written: number;
  skipped: number;
}

export interface SyncStore {
  get<T = unknown>(key: string): Promise<T | undefined>;
  /** Saves locally at once and writes to the backend after the debounce. */
  set<T>(key: string, value: T): void;
  delete(key: string): void;
  /** Calls `listener` on local changes and, when the backend can watch, on changes from other devices. */
  subscribe<T = unknown>(key: string, listener: (value: T | undefined) => void): () => void;
  /** Writes every pending change now. Rejects when the backend write fails. */
  flush(): Promise<void>;
  export(): Promise<SyncExport>;
  /** `merge` (default) keeps the newer `updatedAt` per key. `replace` makes the store equal to the file. */
  import(input: unknown, options?: { mode?: 'merge' | 'replace' }): Promise<ImportResult>;
  readonly status: SyncStatusInfo;
  onStatus(listener: (info: SyncStatusInfo) => void): () => void;
  /** Lifts a quota pause early (for example after the user upgrades nothing but waits a day in an open tab). */
  resume(): void;
  dispose(): Promise<void>;
}

export class SyncFormatError extends Error {
  override name = 'SyncFormatError';
}

/** Firestore reports used-up daily quota as `resource-exhausted`. */
export function isQuotaError(error: unknown): boolean {
  if (!isObject(error)) return false;
  return error.code === 'resource-exhausted' || error.code === 'firestore/resource-exhausted';
}

/**
 * Next daily quota reset. Firestore Spark quotas reset at midnight Pacific time, which is 07:00 or 08:00 UTC.
 * 08:00 UTC is after the reset in both summer and winter time.
 */
export function nextQuotaReset(now: number): number {
  const d = new Date(now);
  const reset = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 8);
  return reset > now ? reset : reset + 86_400_000;
}

const KEY_PATTERN = /^[A-Za-z0-9_.:-]{1,200}$/;

/** Keys become Firestore document IDs: letters, digits, `_ . : -`, at most 200 characters, not `.`, `..` or `__x__`. */
export function assertKey(key: string): void {
  if (typeof key !== 'string' || !KEY_PATTERN.test(key) || key === '.' || key === '..' || /^__.*__$/.test(key)) {
    throw new TypeError(`Invalid sync key: ${JSON.stringify(key)}`);
  }
}

/** Firestore documents are limited to 1 MiB; keep values below that with room for the field names. */
export const MAX_VALUE_BYTES = 1_000_000;

/** Returns a JSON copy of `value`, so later changes by the caller do not leak into pending writes. */
export function cloneValue<T>(value: T): T {
  if (value === undefined) throw new TypeError('Sync values cannot be undefined; use delete(key) instead.');
  const json = JSON.stringify(value);
  if (json === undefined) throw new TypeError('Sync values must be JSON values.');
  const bytes = new TextEncoder().encode(json).length;
  if (bytes > MAX_VALUE_BYTES) throw new RangeError(`Sync value is ${bytes} bytes; the limit is ${MAX_VALUE_BYTES}.`);
  return JSON.parse(json) as T;
}

/** True when `a` exists and is newer than `b`. */
export function isNewer(a: SyncRecord | undefined, b: SyncRecord | undefined): boolean {
  return a !== undefined && (b === undefined || a.updatedAt > b.updatedAt);
}

export function parseRecord(raw: unknown, key = '?'): SyncRecord {
  if (!isObject(raw) || typeof raw.updatedAt !== 'number' || !Number.isFinite(raw.updatedAt) || raw.updatedAt < 0) {
    throw new SyncFormatError(`Entry ${JSON.stringify(key)} needs a numeric updatedAt.`);
  }
  if (raw.deleted === true) return { value: null, updatedAt: raw.updatedAt, deleted: true };
  if (!('value' in raw) || raw.value === undefined) {
    throw new SyncFormatError(`Entry ${JSON.stringify(key)} has no value.`);
  }
  return { value: raw.value, updatedAt: raw.updatedAt };
}

/** Checks a parsed or raw JSON export. Throws `SyncFormatError` when it is not an oriz-sync export. */
export function parseSyncExport(input: unknown): SyncExport {
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input) as unknown;
    } catch (error) {
      throw new SyncFormatError(`Backup is not valid JSON: ${(error as Error).message}`);
    }
  }
  if (
    !isObject(data) ||
    data.format !== SYNC_EXPORT_FORMAT ||
    data.version !== SYNC_EXPORT_VERSION ||
    !isObject(data.entries)
  ) {
    throw new SyncFormatError(`Not an ${SYNC_EXPORT_FORMAT} export (format "${SYNC_EXPORT_FORMAT}", version 1).`);
  }
  const entries: Record<string, SyncRecord> = {};
  for (const [key, raw] of Object.entries(data.entries)) {
    try {
      assertKey(key);
    } catch {
      throw new SyncFormatError(`Invalid key in export: ${JSON.stringify(key)}`);
    }
    entries[key] = parseRecord(raw, key);
  }
  return {
    format: SYNC_EXPORT_FORMAT,
    version: SYNC_EXPORT_VERSION,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : new Date(0).toISOString(),
    entries,
  };
}

/** Builds an export from a record map. Keys are sorted so the file diffs cleanly. */
export function toSyncExport(records: Map<string, SyncRecord>, now: number): SyncExport {
  const entries: Record<string, SyncRecord> = {};
  for (const key of [...records.keys()].sort()) {
    const record = records.get(key);
    if (record) entries[key] = record;
  }
  return { format: SYNC_EXPORT_FORMAT, version: SYNC_EXPORT_VERSION, exportedAt: new Date(now).toISOString(), entries };
}

const RETRY_BASE_MS = 2000;
const RETRY_MAX_MS = 60_000;

export function createSyncStore(docs: DocStore, options: SyncStoreOptions = {}): SyncStore {
  const debounceMs = options.debounceMs ?? 1000;
  const maxWaitMs = Math.max(options.maxWaitMs ?? 5000, debounceMs);
  const now = options.now ?? Date.now;

  const pending = new Map<string, SyncRecord>();
  const keyListeners = new Map<string, Set<(record: SyncRecord | undefined) => void>>();
  const statusListeners = new Set<(info: SyncStatusInfo) => void>();
  const unwatchers = new Set<() => void>();
  const inflight = new Set<Promise<void>>();

  let timer: ReturnType<typeof setTimeout> | undefined;
  let firstPendingAt: number | undefined;
  let status: SyncStatus = 'idle';
  let lastError: unknown;
  let pausedUntil: number | undefined;
  let retries = 0;
  let lastStamp = 0;
  let disposed = false;

  // Strictly increasing, so two changes in the same millisecond still have an order.
  function stamp(): number {
    lastStamp = Math.max(now(), lastStamp + 1);
    return lastStamp;
  }

  function info(): SyncStatusInfo {
    const out: SyncStatusInfo = { status, pending: pending.size };
    if (pausedUntil !== undefined) out.pausedUntil = pausedUntil;
    if (lastError !== undefined) out.error = lastError;
    return out;
  }

  function setStatus(next: SyncStatus, error?: unknown): void {
    status = next;
    lastError = error;
    const snapshot = info();
    for (const listener of statusListeners) listener(snapshot);
  }

  function emit(key: string, record: SyncRecord | undefined): void {
    for (const listener of keyListeners.get(key) ?? []) listener(record);
  }

  function arm(ms: number): void {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      // Errors are reported through onError and the status; the timer has no caller to reject to.
      flush().catch(() => undefined);
    }, ms);
  }

  function isPaused(): boolean {
    if (pausedUntil === undefined) return false;
    if (now() < pausedUntil) return true;
    pausedUntil = undefined;
    return false;
  }

  function schedule(): void {
    if (disposed || pending.size === 0) return;
    if (isPaused()) {
      arm(Math.max(0, (pausedUntil ?? now()) - now()));
      setStatus('paused', lastError);
      return;
    }
    const t = now();
    firstPendingAt ??= t;
    arm(Math.max(0, Math.min(debounceMs, firstPendingAt + maxWaitMs - t)));
    if (status !== 'saving' && status !== 'error') setStatus('pending');
  }

  function queue(key: string, record: SyncRecord): void {
    pending.set(key, record);
    emit(key, record);
    schedule();
  }

  async function flush(): Promise<void> {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    if (pending.size === 0) {
      await Promise.all(inflight);
      return;
    }
    if (isPaused()) {
      schedule();
      return;
    }
    const batch = [...pending.entries()];
    pending.clear();
    firstPendingAt = undefined;
    setStatus('saving');
    // Writes are not chained: Firestore keeps the order of calls from one client, and an offline
    // write stays unresolved until the server answers, which must not block newer changes.
    const write = docs.writeMany(batch).then(
      () => {
        retries = 0;
        if (inflight.size <= 1 && status !== 'paused') setStatus(pending.size > 0 ? 'pending' : 'idle');
      },
      (error: unknown) => {
        for (const [key, record] of batch) {
          if (!isNewer(pending.get(key), record)) pending.set(key, record);
        }
        options.onError?.(error);
        if (isQuotaError(error)) {
          pausedUntil = nextQuotaReset(now());
          setStatus('paused', error);
          arm(pausedUntil - now());
        } else {
          setStatus('error', error);
          arm(Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** retries));
          retries += 1;
        }
        throw error;
      },
    );
    inflight.add(write);
    try {
      await write;
    } finally {
      inflight.delete(write);
    }
    if (pending.size > 0) schedule();
  }

  async function snapshot(): Promise<Map<string, SyncRecord>> {
    const records = await docs.list();
    for (const [key, record] of pending) {
      if (isNewer(record, records.get(key))) records.set(key, record);
    }
    return records;
  }

  const onHide = (): void => {
    if (typeof document === 'undefined' || document.visibilityState === 'hidden') flush().catch(() => undefined);
  };
  const hideHooks = (options.flushOnHide ?? true) && typeof document !== 'undefined' && typeof window !== 'undefined';
  if (hideHooks) {
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
  }

  return {
    async get<T = unknown>(key: string): Promise<T | undefined> {
      assertKey(key);
      const record = pending.get(key) ?? (await docs.read(key));
      return record === undefined || record.deleted ? undefined : (record.value as T);
    },

    set<T>(key: string, value: T): void {
      assertKey(key);
      queue(key, { value: cloneValue(value), updatedAt: stamp() });
    },

    delete(key: string): void {
      assertKey(key);
      queue(key, { value: null, updatedAt: stamp(), deleted: true });
    },

    subscribe<T = unknown>(key: string, listener: (value: T | undefined) => void): () => void {
      assertKey(key);
      const wrapped = (record: SyncRecord | undefined): void => {
        listener(record === undefined || record.deleted ? undefined : (record.value as T));
      };
      let set = keyListeners.get(key);
      if (!set) {
        set = new Set();
        keyListeners.set(key, set);
      }
      set.add(wrapped);
      const unwatch = docs.watch?.(key, (record) => {
        // A remote snapshot older than an unsaved local change would flash old data; skip it.
        if (isNewer(pending.get(key), record)) return;
        wrapped(record);
      });
      const off = (): void => {
        keyListeners.get(key)?.delete(wrapped);
        if (unwatch) {
          unwatch();
          unwatchers.delete(unwatch);
        }
      };
      if (unwatch) unwatchers.add(unwatch);
      return off;
    },

    flush,

    async export(): Promise<SyncExport> {
      return toSyncExport(await snapshot(), now());
    },

    async import(input: unknown, importOptions: { mode?: 'merge' | 'replace' } = {}): Promise<ImportResult> {
      const data = parseSyncExport(input);
      const mode = importOptions.mode ?? 'merge';
      const current = await snapshot();
      let written = 0;
      let skipped = 0;
      for (const [key, record] of Object.entries(data.entries)) {
        if (mode === 'replace') {
          queue(key, { ...record, updatedAt: stamp() });
          written += 1;
        } else if (isNewer(record, current.get(key))) {
          queue(key, record);
          written += 1;
        } else {
          skipped += 1;
        }
      }
      if (mode === 'replace') {
        for (const [key, record] of current) {
          if (!(key in data.entries) && !record.deleted) {
            queue(key, { value: null, updatedAt: stamp(), deleted: true });
            written += 1;
          }
        }
      }
      if (written > 0) await flush();
      return { written, skipped };
    },

    get status(): SyncStatusInfo {
      return info();
    },

    onStatus(listener: (info: SyncStatusInfo) => void): () => void {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },

    resume(): void {
      pausedUntil = undefined;
      if (pending.size > 0) schedule();
      else setStatus('idle');
    },

    async dispose(): Promise<void> {
      if (hideHooks) {
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', onHide);
      }
      for (const unwatch of unwatchers) unwatch();
      unwatchers.clear();
      keyListeners.clear();
      try {
        await flush();
      } finally {
        disposed = true;
        if (timer !== undefined) clearTimeout(timer);
        timer = undefined;
      }
    },
  };
}

/** In-memory `DocStore` for tests, signed-out use and demos. */
export function createMemoryDocStore(
  initial?: Map<string, SyncRecord>,
): DocStore & { records: Map<string, SyncRecord> } {
  const records = new Map(initial);
  const watchers = new Map<string, Set<(record: SyncRecord | undefined) => void>>();
  return {
    records,
    async read(key) {
      return records.get(key);
    },
    async writeMany(entries) {
      for (const [key, record] of entries) {
        records.set(key, record);
        for (const watcher of watchers.get(key) ?? []) watcher(record);
      }
    },
    async list() {
      return new Map(records);
    },
    watch(key, listener) {
      let set = watchers.get(key);
      if (!set) {
        set = new Set();
        watchers.set(key, set);
      }
      set.add(listener);
      return () => set.delete(listener);
    },
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
