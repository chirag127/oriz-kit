import { describe, expect, it, vi } from 'vitest';
import {
  type AccessTokenProvider,
  createDriveBackup,
  createGisTokenProvider,
  createMemoryDocStore,
  createSyncStore,
  DRIVE_FILE_SCOPE,
  DriveError,
  type GisOAuth2,
  type GisTokenClientConfig,
  type SyncRecord,
} from '../src/index.js';

function fakeGis(responses: Array<{ access_token?: string; expires_in?: number; error?: string }>) {
  const configs: GisTokenClientConfig[] = [];
  const oauth2: GisOAuth2 = {
    initTokenClient(config) {
      configs.push(config);
      return {
        requestAccessToken() {
          const next = responses.shift() ?? { error: 'no_more' };
          queueMicrotask(() => config.callback(next));
        },
      };
    },
    revoke: vi.fn((_token: string, done?: () => void) => done?.()),
  };
  return { oauth2, configs };
}

describe('createGisTokenProvider', () => {
  it('requests drive.file and caches the token in memory until it expires', async () => {
    let t = 0;
    const gis = fakeGis([
      { access_token: 'tok-1', expires_in: 3600 },
      { access_token: 'tok-2', expires_in: 3600 },
    ]);
    const provider = createGisTokenProvider({
      clientId: 'client.apps.googleusercontent.com',
      oauth2: gis.oauth2,
      now: () => t,
    });
    expect(await provider.getToken()).toBe('tok-1');
    expect(gis.configs[0]?.scope).toBe(DRIVE_FILE_SCOPE);
    expect(await provider.getToken()).toBe('tok-1');
    expect(gis.configs).toHaveLength(1);
    t = 3_600_000;
    expect(await provider.getToken()).toBe('tok-2');
  });

  it('never writes the token to web storage', async () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { setItem });
    vi.stubGlobal('sessionStorage', { setItem });
    try {
      const gis = fakeGis([{ access_token: 'secret-token', expires_in: 3600 }]);
      const provider = createGisTokenProvider({ clientId: 'c', oauth2: gis.oauth2 });
      await provider.getToken();
      expect(setItem).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shares one popup between concurrent callers', async () => {
    const gis = fakeGis([{ access_token: 'one', expires_in: 3600 }]);
    const provider = createGisTokenProvider({ clientId: 'c', oauth2: gis.oauth2 });
    const [a, b] = await Promise.all([provider.getToken(), provider.getToken()]);
    expect([a, b]).toEqual(['one', 'one']);
    expect(gis.configs).toHaveLength(1);
  });

  it('rejects with DriveError when the user denies access', async () => {
    const gis = fakeGis([{ error: 'access_denied' }]);
    const provider = createGisTokenProvider({ clientId: 'c', oauth2: gis.oauth2 });
    await expect(provider.getToken()).rejects.toMatchObject({ name: 'DriveError', code: 'access_denied' });
  });

  it('revokes and forgets the token', async () => {
    const gis = fakeGis([{ access_token: 'x', expires_in: 3600 }]);
    const provider = createGisTokenProvider({ clientId: 'c', oauth2: gis.oauth2 });
    await provider.getToken();
    await provider.revokeToken();
    expect(gis.oauth2.revoke).toHaveBeenCalledWith('x', expect.any(Function));
    expect(provider.hasValidToken()).toBe(false);
  });
});

/** Minimal fake of the Drive v3 REST endpoints used by the backup client. */
function fakeDrive() {
  const files = new Map<string, { name: string; content: string; trashed: boolean }>();
  const calls: Array<{ method: string; url: string }> = [];
  let nextId = 1;
  let expireOnce = false;

  function parseMultipart(body: string): { meta: Record<string, unknown>; content: string } {
    const boundary = body.split('\r\n')[0] ?? '';
    const parts = body.split(boundary).slice(1, 3);
    const read = (part: string) => part.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '');
    return { meta: JSON.parse(read(parts[0] ?? '')) as Record<string, unknown>, content: read(parts[1] ?? '') };
  }

  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    calls.push({ method, url: `${url.origin}${url.pathname}` });
    const auth = new Headers(init?.headers).get('Authorization');
    if (expireOnce) {
      expireOnce = false;
      return new Response('expired', { status: 401 });
    }
    if (!auth?.startsWith('Bearer ')) return new Response('no auth', { status: 401 });

    if (method === 'GET' && url.pathname === '/drive/v3/files') {
      const q = url.searchParams.get('q') ?? '';
      const name = /name = '(.*)' and/.exec(q)?.[1];
      const found = [...files.entries()]
        .filter(([, f]) => f.name === name && !f.trashed)
        .map(([id, f]) => ({ id, name: f.name }));
      return Response.json({ files: found.slice(-1) });
    }
    if (method === 'POST' && url.pathname === '/upload/drive/v3/files') {
      const { meta, content } = parseMultipart(String(init?.body));
      const id = `file${nextId++}`;
      files.set(id, { name: String(meta.name), content, trashed: false });
      return Response.json({ id, name: meta.name });
    }
    const update = /^\/upload\/drive\/v3\/files\/(.+)$/.exec(url.pathname);
    if (method === 'PATCH' && update) {
      const id = decodeURIComponent(update[1] ?? '');
      const file = files.get(id);
      if (!file || file.trashed) return new Response('not found', { status: 404 });
      file.content = parseMultipart(String(init?.body)).content;
      return Response.json({ id, name: file.name });
    }
    const get = /^\/drive\/v3\/files\/(.+)$/.exec(url.pathname);
    if (method === 'GET' && get && url.searchParams.get('alt') === 'media') {
      const file = files.get(decodeURIComponent(get[1] ?? ''));
      if (!file || file.trashed) return new Response('not found', { status: 404 });
      return new Response(file.content, { status: 200 });
    }
    return new Response('unexpected', { status: 400 });
  });

  return {
    files,
    calls,
    fetch: fetch as unknown as typeof globalThis.fetch,
    expireNext() {
      expireOnce = true;
    },
  };
}

function fakeTokens(): AccessTokenProvider & { gets: number; clears: number } {
  const p = {
    gets: 0,
    clears: 0,
    async getToken() {
      p.gets += 1;
      return `token-${p.gets}`;
    },
    clearToken() {
      p.clears += 1;
    },
    async revokeToken() {},
    hasValidToken: () => true,
  };
  return p;
}

describe('createDriveBackup', () => {
  it('creates the visible file first, then updates the same file', async () => {
    const drive = fakeDrive();
    const onFileId = vi.fn();
    const client = createDriveBackup({ tokenProvider: fakeTokens(), fetch: drive.fetch, onFileId });
    const store = createSyncStore(createMemoryDocStore(), { flushOnHide: false });
    store.set('a', 1);

    const first = await client.backup(store);
    expect(first.action).toBe('created');
    expect(first.entryCount).toBe(1);
    expect(onFileId).toHaveBeenCalledWith('file1');

    store.set('b', 2);
    const second = await client.backup(store);
    expect(second.action).toBe('updated');
    expect(second.file.id).toBe('file1');
    expect(drive.files.size).toBe(1);
    expect(JSON.parse(drive.files.get('file1')?.content ?? '{}').entries.b.value).toBe(2);
    expect(drive.calls.map((c) => c.method)).toEqual(['GET', 'POST', 'PATCH']);
  });

  it('finds an existing backup by name on a new device and updates it', async () => {
    const drive = fakeDrive();
    drive.files.set('existing', { name: 'oriz-backup.json', content: '{}', trashed: false });
    const client = createDriveBackup({ tokenProvider: fakeTokens(), fetch: drive.fetch });
    const store = createSyncStore(createMemoryDocStore(), { flushOnHide: false });
    const result = await client.backup(store);
    expect(result).toMatchObject({ action: 'updated', file: { id: 'existing' } });
  });

  it('creates a new file when the remembered one was deleted', async () => {
    const drive = fakeDrive();
    const client = createDriveBackup({ tokenProvider: fakeTokens(), fetch: drive.fetch, fileId: 'gone' });
    const store = createSyncStore(createMemoryDocStore(), { flushOnHide: false });
    const result = await client.backup(store);
    expect(result.action).toBe('created');
    expect(client.fileId).toBe('file1');
  });

  it('restores and keeps the newer updatedAt per key', async () => {
    const drive = fakeDrive();
    const backup = {
      format: 'oriz-sync',
      version: 1,
      exportedAt: '2026-12-09T00:00:00.000Z',
      entries: {
        stale: { value: 'from-backup', updatedAt: 100 },
        fresh: { value: 'from-backup', updatedAt: 900 },
        onlyInBackup: { value: 'from-backup', updatedAt: 50 },
      },
    };
    drive.files.set('f', { name: 'oriz-backup.json', content: JSON.stringify(backup), trashed: false });
    const docs = createMemoryDocStore(
      new Map<string, SyncRecord>([
        ['stale', { value: 'local', updatedAt: 500 }],
        ['fresh', { value: 'local', updatedAt: 500 }],
      ]),
    );
    const store = createSyncStore(docs, { flushOnHide: false });
    const client = createDriveBackup({ tokenProvider: fakeTokens(), fetch: drive.fetch });

    const result = await client.restore(store);
    expect(result).toMatchObject({ found: true, written: 2, skipped: 1, exportedAt: backup.exportedAt });
    expect(docs.records.get('stale')?.value).toBe('local');
    expect(docs.records.get('fresh')?.value).toBe('from-backup');
    expect(docs.records.get('onlyInBackup')?.value).toBe('from-backup');
  });

  it('reports found: false when there is no backup', async () => {
    const drive = fakeDrive();
    const client = createDriveBackup({ tokenProvider: fakeTokens(), fetch: drive.fetch });
    const store = createSyncStore(createMemoryDocStore(), { flushOnHide: false });
    expect(await client.restore(store)).toEqual({ found: false, written: 0, skipped: 0 });
  });

  it('refreshes the token once on 401', async () => {
    const drive = fakeDrive();
    const tokens = fakeTokens();
    const client = createDriveBackup({ tokenProvider: tokens, fetch: drive.fetch });
    drive.expireNext();
    expect(await client.findFile()).toBeUndefined();
    expect(tokens.clears).toBe(1);
    expect(tokens.gets).toBe(2);
  });

  it('throws DriveError with the HTTP status on other failures', async () => {
    const fetch = vi.fn(async () => new Response('boom', { status: 500 })) as unknown as typeof globalThis.fetch;
    const client = createDriveBackup({ tokenProvider: fakeTokens(), fetch });
    const error = await client.findFile().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DriveError);
    expect(error).toMatchObject({ status: 500, code: 'drive_list_failed' });
  });
});
