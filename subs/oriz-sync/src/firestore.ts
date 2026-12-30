// Firestore Spark adapter under users/{uid}/{namespace}/{key}.
// Kept in its own subpath (@chirag127/oriz-sync/firestore) so apps can dynamic-import it after sign-in
// and keep Firebase out of public-page bundles.

import type { FirebaseApp } from 'firebase/app';
import {
  collection,
  doc,
  type Firestore,
  getDoc,
  getDocs,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  writeBatch,
} from 'firebase/firestore';
import {
  assertKey,
  createSyncStore,
  type DocStore,
  isQuotaError,
  parseRecord,
  type SyncRecord,
  type SyncStore,
  type SyncStoreOptions,
} from './core.js';

/** Firestore allows at most 500 writes in one WriteBatch. */
export const FIRESTORE_BATCH_LIMIT = 500;

export const DEFAULT_NAMESPACE = 'items';

/** Subset of `firebase/firestore` used here. Pass a mock in tests to avoid network or IndexedDB. */
export interface FirestoreSdk {
  initializeFirestore: typeof initializeFirestore;
  getFirestore: typeof getFirestore;
  persistentLocalCache: typeof persistentLocalCache;
  persistentMultipleTabManager: typeof persistentMultipleTabManager;
  memoryLocalCache: typeof memoryLocalCache;
  collection: typeof collection;
  doc: typeof doc;
  getDoc: typeof getDoc;
  getDocs: typeof getDocs;
  writeBatch: typeof writeBatch;
  onSnapshot: typeof onSnapshot;
}

const defaultSdk: FirestoreSdk = {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  collection,
  doc,
  getDoc,
  getDocs,
  writeBatch,
  onSnapshot,
};

export interface PersistentFirestoreOptions {
  /** Non-default Firestore database ID, if used. */
  databaseId?: string;
  /** Approximate on-disk cache threshold in bytes (defaults to Firestore's 40 MB). */
  cacheSizeBytes?: number;
  /** Called if persistent IndexedDB cache fails and we fall back to in-memory cache. */
  onCacheFallback?: (error: unknown) => void;
  /** Override Firestore SDK functions (for unit tests). */
  sdk?: FirestoreSdk;
}

/**
 * Starts Firestore with the persistent multi-tab IndexedDB cache.
 * Falls back to `getFirestore()` if already initialized in this tab, or to `memoryLocalCache()`
 * when IndexedDB is unavailable or over quota (avoids firebase-js-sdk #10614).
 */
export function initPersistentFirestore(app: FirebaseApp, options: PersistentFirestoreOptions = {}): Firestore {
  const sdk = options.sdk ?? defaultSdk;
  const cacheSettings =
    options.cacheSizeBytes !== undefined
      ? { tabManager: sdk.persistentMultipleTabManager(), cacheSizeBytes: options.cacheSizeBytes }
      : { tabManager: sdk.persistentMultipleTabManager() };

  try {
    return sdk.initializeFirestore(app, { localCache: sdk.persistentLocalCache(cacheSettings) }, options.databaseId);
  } catch (error) {
    if (isAlreadyInitializedError(error)) {
      return options.databaseId !== undefined ? sdk.getFirestore(app, options.databaseId) : sdk.getFirestore(app);
    }
    options.onCacheFallback?.(error);
    try {
      return sdk.initializeFirestore(app, { localCache: sdk.memoryLocalCache() }, options.databaseId);
    } catch (fallbackError) {
      if (isAlreadyInitializedError(fallbackError)) {
        return options.databaseId !== undefined ? sdk.getFirestore(app, options.databaseId) : sdk.getFirestore(app);
      }
      throw fallbackError;
    }
  }
}

export interface FirestoreDocStoreOptions {
  /** Subcollection name under `users/{uid}/`. Default `"items"`. */
  namespace?: string;
  /** Called for malformed remote documents or listener errors. */
  onError?: (error: unknown) => void;
  /** Override Firestore SDK functions (for unit tests). */
  sdk?: FirestoreSdk;
}

const SEGMENT_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/;

function assertSegment(value: string, label: string): void {
  if (typeof value !== 'string' || !SEGMENT_PATTERN.test(value) || value === '.' || value === '..') {
    throw new TypeError(`Invalid Firestore ${label}: ${JSON.stringify(value)}`);
  }
}

/**
 * Creates a `DocStore` mapped to `users/{uid}/{namespace}/{key}` in Firestore.
 * Matches `firestore.rules` where each user can only read and write under `users/{uid}/**`.
 */
export function createFirestoreDocStore(db: Firestore, uid: string, options: FirestoreDocStoreOptions = {}): DocStore {
  assertSegment(uid, 'uid');
  const namespace = options.namespace ?? DEFAULT_NAMESPACE;
  assertSegment(namespace, 'namespace');
  const sdk = options.sdk ?? defaultSdk;

  const colRef = () => sdk.collection(db, 'users', uid, namespace);
  const docRef = (key: string) => {
    assertKey(key);
    return sdk.doc(db, 'users', uid, namespace, key);
  };

  return {
    async read(key: string): Promise<SyncRecord | undefined> {
      const snap = await sdk.getDoc(docRef(key));
      if (!snap.exists()) return undefined;
      return parseRecord(snap.data(), key);
    },

    async writeMany(entries: ReadonlyArray<readonly [string, SyncRecord]>): Promise<void> {
      if (entries.length === 0) return;
      for (let i = 0; i < entries.length; i += FIRESTORE_BATCH_LIMIT) {
        const slice = entries.slice(i, i + FIRESTORE_BATCH_LIMIT);
        const batch = sdk.writeBatch(db);
        for (const [key, record] of slice) {
          const payload: Record<string, unknown> = {
            value: record.value,
            updatedAt: record.updatedAt,
          };
          if (record.deleted) payload.deleted = true;
          batch.set(docRef(key), payload);
        }
        await batch.commit();
      }
    },

    async list(): Promise<Map<string, SyncRecord>> {
      const snap = await sdk.getDocs(colRef());
      const out = new Map<string, SyncRecord>();
      for (const item of snap.docs) {
        try {
          assertKey(item.id);
          out.set(item.id, parseRecord(item.data(), item.id));
        } catch (error) {
          options.onError?.(error);
        }
      }
      return out;
    },

    watch(key: string, listener: (record: SyncRecord | undefined) => void): () => void {
      let stopped = false;
      let unsubscribe: (() => void) | undefined;

      unsubscribe = sdk.onSnapshot(docRef(key), {
        next(snap) {
          if (stopped) return;
          if (!snap.exists()) {
            listener(undefined);
            return;
          }
          try {
            listener(parseRecord(snap.data(), key));
          } catch (error) {
            options.onError?.(error);
          }
        },
        error(err) {
          if (stopped) return;
          options.onError?.(err);
          // Mitigate firebase-js-sdk #10762: stop listening on IndexedDB QuotaExceededError or
          // daily quota exhaustion so the client does not enter a tight reconnect loop.
          if (isQuotaError(err) || isStorageQuotaError(err)) {
            stopped = true;
            unsubscribe?.();
          }
        },
      });

      return () => {
        stopped = true;
        unsubscribe?.();
      };
    },
  };
}

export interface FirestoreSyncStoreOptions extends SyncStoreOptions, PersistentFirestoreOptions {
  /** Signed-in Firebase Auth user ID. All data lives under `users/{uid}/`. */
  uid: string;
  /** Either pass an existing `Firestore` instance or a `FirebaseApp` to initialize with persistent cache. */
  db?: Firestore;
  app?: FirebaseApp;
  /** Subcollection name under `users/{uid}/`. Default `"items"`. */
  namespace?: string;
}

/**
 * Convenience entry point: initializes persistent multi-tab Firestore (when `app` is given)
 * and wraps `users/{uid}/{namespace}` in a debounced `SyncStore`.
 */
export function createFirestoreSyncStore(options: FirestoreSyncStoreOptions): SyncStore {
  const db =
    options.db ??
    (options.app !== undefined
      ? initPersistentFirestore(options.app, {
          databaseId: options.databaseId,
          cacheSizeBytes: options.cacheSizeBytes,
          onCacheFallback: options.onCacheFallback,
          sdk: options.sdk,
        })
      : undefined);

  if (db === undefined) {
    throw new TypeError('createFirestoreSyncStore requires either `db` or `app`.');
  }

  const docs = createFirestoreDocStore(db, options.uid, {
    namespace: options.namespace,
    onError: options.onError,
    sdk: options.sdk,
  });

  return createSyncStore(docs, options);
}

/** True for browser IndexedDB `QuotaExceededError` (firebase-js-sdk #10762). */
export function isStorageQuotaError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const err = error as { name?: unknown; message?: unknown; code?: unknown };
  if (err.name === 'QuotaExceededError') return true;
  if (typeof err.message === 'string' && err.message.includes('QuotaExceededError')) return true;
  return false;
}

function isAlreadyInitializedError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const err = error as { code?: unknown; message?: unknown };
  const msg = typeof err.message === 'string' ? err.message : '';
  return (
    msg.includes('already been called') ||
    msg.includes('already been started') ||
    (err.code === 'failed-precondition' && msg.toLowerCase().includes('initializefirestore'))
  );
}
