# @chirag127/oriz-sync

Per-user sync store for static Next.js apps on Cloudflare:

- **Firestore Spark** (`@chirag127/oriz-sync/firestore`): stores data under `users/{uid}/{namespace}/{key}` with `persistentLocalCache` and `persistentMultipleTabManager`, debounced batched writes, tombstones, and a quota-pause fallback so apps keep running from the local copy when daily Spark limits are hit.
- **Export and import** (`@chirag127/oriz-sync`): portable `oriz-sync` v1 JSON format. Merge mode keeps the newer `updatedAt` per key and respects delete tombstones.
- **Google Drive backup** (`@chirag127/oriz-sync/drive`): opt-in visible JSON file in the customer's own Google Drive using scope `drive.file` and Google Identity Services (`initTokenClient`). OAuth access tokens stay in memory only. First backup calls `files.create`; later backups call `files.update`. Restore merges while keeping the newer `updatedAt`.
- **Security rules** (`@chirag127/oriz-sync/firestore.rules`): allows read and write under `users/{uid}/**` only when `request.auth.uid == uid`, and denies everything else.

## Install

```bash
pnpm add @chirag127/oriz-sync
# Optional peer dependency (only needed when using @chirag127/oriz-sync/firestore)
pnpm add firebase
```

## Firestore usage (lazy-loaded after sign-in)

Keep Firebase out of public tool pages by importing `@chirag127/oriz-sync/firestore` dynamically after sign-in:

```ts
const [{ getApp }, { createFirestoreSyncStore }] = await Promise.all([
  import('firebase/app'),
  import('@chirag127/oriz-sync/firestore'),
]);

const store = createFirestoreSyncStore({
  app: getApp(),
  uid: user.uid,
  namespace: 'items',
  debounceMs: 1000,
  maxWaitMs: 5000,
});

store.set('settings', { theme: 'dark' });
const settings = await store.get<{ theme: string }>('settings');
```

## Google Drive visible-file backup

```ts
import { createDriveBackup, createGisTokenProvider } from '@chirag127/oriz-sync/drive';

const tokenProvider = createGisTokenProvider({
  clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!,
});

const drive = createDriveBackup({
  tokenProvider,
  fileName: 'oriz-backup.json',
});

// First call uses files.create; subsequent calls use files.update.
await drive.backup(store);

// Downloads the file and keeps the newer updatedAt per key.
const result = await drive.restore(store);
```

## Firestore security rules

Deploy `packages/sync/firestore.rules` (also exported as `@chirag127/oriz-sync/firestore.rules`) with your Firebase project:

```
users/{uid}/** -> allow read, write only if request.auth != null && request.auth.uid == uid
everything else -> deny
```
