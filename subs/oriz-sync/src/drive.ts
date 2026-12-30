// Opt-in visible-file backup and restore in the customer's own Google Drive.
// Uses scope `drive.file` (access only to files created or opened by this app) and
// Google Identity Services (`initTokenClient`) with the OAuth access token kept in memory only.

import { type ImportResult, parseSyncExport, type SyncExport, type SyncStore } from './core.js';

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
export const DEFAULT_BACKUP_FILE_NAME = 'oriz-backup.json';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

/** Margin subtracted from `expires_in` so we refresh before Google rejects the token. */
const TOKEN_SKEW_MS = 60_000;

/** Subset of Google Identity Services `google.accounts.oauth2` used here. */
export interface GisTokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
  error_description?: string;
}

export interface GisClientError {
  type: 'popup_failed_to_open' | 'popup_closed' | 'unknown' | string;
  message?: string;
}

export interface GisTokenClient {
  requestAccessToken(overrideConfig?: { prompt?: '' | 'none' | 'consent' | 'select_account'; hint?: string }): void;
}

export interface GisTokenClientConfig {
  client_id: string;
  scope: string;
  callback: (response: GisTokenResponse) => void;
  error_callback?: (error: GisClientError) => void;
  hint?: string;
}

export interface GisOAuth2 {
  initTokenClient(config: GisTokenClientConfig): GisTokenClient;
  revoke?(token: string, done?: () => void): void;
}

export class DriveError extends Error {
  override name = 'DriveError';
  readonly code: string;
  readonly status?: number;

  constructor(message: string, code: string, status?: number) {
    super(message);
    this.code = code;
    if (status !== undefined) this.status = status;
  }
}

export interface AccessTokenProvider {
  /** Returns a valid OAuth access token kept in memory only. */
  getToken(options?: { forceRefresh?: boolean; prompt?: '' | 'none' | 'consent' | 'select_account' }): Promise<string>;
  /** Clears the in-memory token without revoking consent. */
  clearToken(): void;
  /** Revokes the current in-memory token (when supported) and clears it. */
  revokeToken(): Promise<void>;
  /** True when a non-expired token is currently held in memory. */
  hasValidToken(): boolean;
}

export interface GisTokenProviderOptions {
  /** OAuth 2.0 Web Client ID from Google Cloud Console. */
  clientId: string;
  /** OAuth scope. Defaults to `DRIVE_FILE_SCOPE` (`drive.file`). */
  scope?: string;
  /** Optional email hint for the Google account chooser. */
  hint?: string;
  /** Override GIS OAuth2 object (for tests or pre-loaded GIS). */
  oauth2?: GisOAuth2;
  /** Custom loader for the GIS script (defaults to injecting `accounts.google.com/gsi/client`). */
  loadGis?: () => Promise<GisOAuth2>;
  now?: () => number;
}

/**
 * Wraps GIS `initTokenClient` and keeps the access token strictly in closure memory
 * (never in `localStorage`, `sessionStorage`, IndexedDB, or cookies).
 */
export function createGisTokenProvider(options: GisTokenProviderOptions): AccessTokenProvider {
  if (!options.clientId) {
    throw new TypeError('createGisTokenProvider requires a non-empty `clientId`.');
  }
  const scope = options.scope ?? DRIVE_FILE_SCOPE;
  const now = options.now ?? Date.now;

  // Token lives only in these closure variables.
  let accessToken: string | undefined;
  let expiresAt = 0;
  let pendingRequest: Promise<string> | undefined;
  let loadedOAuth2: GisOAuth2 | undefined = options.oauth2;

  function hasValidToken(): boolean {
    return accessToken !== undefined && now() < expiresAt;
  }

  function clearToken(): void {
    accessToken = undefined;
    expiresAt = 0;
  }

  async function resolveOAuth2(): Promise<GisOAuth2> {
    if (loadedOAuth2 !== undefined) return loadedOAuth2;
    const loader = options.loadGis ?? loadDefaultGisScript;
    loadedOAuth2 = await loader();
    return loadedOAuth2;
  }

  async function getToken(
    reqOptions: { forceRefresh?: boolean; prompt?: '' | 'none' | 'consent' | 'select_account' } = {},
  ): Promise<string> {
    if (!reqOptions.forceRefresh && hasValidToken() && accessToken !== undefined) {
      return accessToken;
    }
    if (pendingRequest !== undefined) {
      return pendingRequest;
    }

    pendingRequest = (async () => {
      const oauth2 = await resolveOAuth2();
      return new Promise<string>((resolve, reject) => {
        let settled = false;
        const finish = (fn: () => void): void => {
          if (settled) return;
          settled = true;
          fn();
        };

        const client = oauth2.initTokenClient({
          client_id: options.clientId,
          scope,
          ...(options.hint !== undefined ? { hint: options.hint } : {}),
          callback(response) {
            if (response.error || !response.access_token) {
              const code = response.error ?? 'missing_token';
              const desc = response.error_description ?? `Google Drive sign-in failed (${code}).`;
              finish(() => reject(new DriveError(desc, code)));
              return;
            }
            const ttlSec = Number(response.expires_in ?? 3600);
            const ttlMs = Number.isFinite(ttlSec) && ttlSec > 0 ? ttlSec * 1000 : 3_600_000;
            accessToken = response.access_token;
            expiresAt = now() + Math.max(0, ttlMs - TOKEN_SKEW_MS);
            finish(() => resolve(response.access_token as string));
          },
          error_callback(err) {
            finish(() => reject(new DriveError(err.message ?? `Google sign-in popup error (${err.type}).`, err.type)));
          },
        });

        client.requestAccessToken(reqOptions.prompt !== undefined ? { prompt: reqOptions.prompt } : {});
      });
    })();

    try {
      return await pendingRequest;
    } finally {
      pendingRequest = undefined;
    }
  }

  async function revokeToken(): Promise<void> {
    const token = accessToken;
    clearToken();
    if (!token) return;
    const oauth2 = loadedOAuth2;
    if (!oauth2?.revoke) return;
    await new Promise<void>((resolve) => {
      oauth2.revoke?.(token, () => resolve());
    });
  }

  return {
    getToken,
    clearToken,
    revokeToken,
    hasValidToken,
  };
}

let gisScriptPromise: Promise<GisOAuth2> | undefined;

function getWindowOAuth2(): GisOAuth2 | undefined {
  const g = (globalThis as { google?: { accounts?: { oauth2?: GisOAuth2 } } }).google;
  return g?.accounts?.oauth2;
}

function loadDefaultGisScript(): Promise<GisOAuth2> {
  const existing = getWindowOAuth2();
  if (existing !== undefined) return Promise.resolve(existing);
  if (typeof document === 'undefined') {
    return Promise.reject(new DriveError('Google Identity Services requires a browser document.', 'no_document'));
  }
  if (gisScriptPromise !== undefined) return gisScriptPromise;

  gisScriptPromise = new Promise<GisOAuth2>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const oauth2 = getWindowOAuth2();
      if (oauth2 !== undefined) resolve(oauth2);
      else {
        gisScriptPromise = undefined;
        reject(new DriveError('Google Identity Services loaded without google.accounts.oauth2.', 'gis_unavailable'));
      }
    };
    script.onerror = () => {
      gisScriptPromise = undefined;
      reject(new DriveError('Failed to load Google Identity Services script.', 'gis_load_failed'));
    };
    document.head.appendChild(script);
  });
  return gisScriptPromise;
}

export interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
}

export interface DriveBackupResult {
  file: DriveFileMeta;
  /** `"created"` on the first upload (`files.create`); `"updated"` on later uploads (`files.update`). */
  action: 'created' | 'updated';
  entryCount: number;
  exportedAt: string;
}

export interface DriveRestoreResult extends ImportResult {
  found: boolean;
  file?: DriveFileMeta;
  exportedAt?: string;
}

export interface DriveBackupOptions {
  /** Token provider (for example `createGisTokenProvider({ clientId })`). */
  tokenProvider: AccessTokenProvider;
  /** Visible file name in the user's Google Drive root. Default `"oriz-backup.json"`. */
  fileName?: string;
  /** Optional file description shown in Drive's info panel. */
  description?: string;
  /** Known file ID from a previous backup (optional; if omitted, we look up by name). */
  fileId?: string;
  /** Called whenever a file ID is created or discovered so the app can remember it. */
  onFileId?: (fileId: string) => void;
  /** Custom `fetch` implementation (for tests). Defaults to `globalThis.fetch`. */
  fetch?: typeof globalThis.fetch;
}

export interface DriveBackupClient {
  /** Exports the store and writes it to the visible Drive file (`files.create` then `files.update`). */
  backup(store: Pick<SyncStore, 'export'>): Promise<DriveBackupResult>;
  /** Downloads the visible Drive file and merges it into `store`, keeping the newer `updatedAt` per key. */
  restore(store: Pick<SyncStore, 'import'>, options?: { mode?: 'merge' | 'replace' }): Promise<DriveRestoreResult>;
  /** Finds the latest non-trashed backup file created by this app, if any. */
  findFile(): Promise<DriveFileMeta | undefined>;
  /** Current remembered Drive file ID, if any. */
  readonly fileId: string | undefined;
  /** Clears the in-memory OAuth token. */
  clearToken(): void;
  /** Revokes and clears the in-memory OAuth token. */
  revokeToken(): Promise<void>;
}

/**
 * Creates a Google Drive visible-file backup client.
 * - First backup uses `files.create` (multipart upload) in the user's visible Drive root.
 * - Subsequent backups use `files.update` on that same file ID (falling back to `files.create` if deleted).
 * - Restore merges records into the `SyncStore`, keeping the newer `updatedAt` per key.
 */
export function createDriveBackup(options: DriveBackupOptions): DriveBackupClient {
  const fileName = options.fileName ?? DEFAULT_BACKUP_FILE_NAME;
  const description = options.description ?? 'Oriz app data backup (JSON)';
  const fetchFn = options.fetch ?? globalThis.fetch;
  let currentFileId = options.fileId;

  function setFileId(id: string): void {
    if (currentFileId !== id) {
      currentFileId = id;
      options.onFileId?.(id);
    }
  }

  async function authedFetch(url: string, init: RequestInit): Promise<Response> {
    const run = async (forceRefresh: boolean): Promise<Response> => {
      const token = await options.tokenProvider.getToken(forceRefresh ? { forceRefresh: true } : undefined);
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      return fetchFn(url, { ...init, headers });
    };

    const first = await run(false);
    if (first.status === 401) {
      options.tokenProvider.clearToken();
      return run(true);
    }
    return first;
  }

  async function findFile(): Promise<DriveFileMeta | undefined> {
    const escaped = fileName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const params = new URLSearchParams({
      q: `name = '${escaped}' and trashed = false`,
      orderBy: 'modifiedTime desc',
      pageSize: '1',
      fields: 'files(id,name,modifiedTime)',
      spaces: 'drive',
    });
    const res = await authedFetch(`${DRIVE_FILES_API}?${params.toString()}`, { method: 'GET' });
    if (!res.ok) {
      throw await responseError(res, 'drive_list_failed');
    }
    const body = (await res.json()) as { files?: DriveFileMeta[] };
    const found = body.files?.[0];
    if (found?.id) setFileId(found.id);
    return found;
  }

  async function uploadMultipart(
    url: string,
    method: 'POST' | 'PATCH',
    metadata: Record<string, unknown>,
    payloadJson: string,
  ): Promise<Response> {
    const boundary = `oriz_sync_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    const body = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify(metadata),
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      payloadJson,
      `--${boundary}--`,
      '',
    ].join('\r\n');

    return authedFetch(url, {
      method,
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    });
  }

  async function createFile(payloadJson: string): Promise<DriveFileMeta> {
    const params = new URLSearchParams({
      uploadType: 'multipart',
      fields: 'id,name,modifiedTime',
    });
    const res = await uploadMultipart(
      `${DRIVE_UPLOAD_API}?${params.toString()}`,
      'POST',
      { name: fileName, mimeType: 'application/json', description },
      payloadJson,
    );
    if (!res.ok) {
      throw await responseError(res, 'drive_create_failed');
    }
    const file = (await res.json()) as DriveFileMeta;
    if (!file.id) throw new DriveError('Google Drive create response had no file id.', 'drive_invalid_response');
    setFileId(file.id);
    return file;
  }

  async function updateFile(fileId: string, payloadJson: string): Promise<DriveFileMeta | undefined> {
    const params = new URLSearchParams({
      uploadType: 'multipart',
      fields: 'id,name,modifiedTime',
    });
    const res = await uploadMultipart(
      `${DRIVE_UPLOAD_API}/${encodeURIComponent(fileId)}?${params.toString()}`,
      'PATCH',
      { name: fileName, description },
      payloadJson,
    );
    if (res.status === 404) {
      return undefined;
    }
    if (!res.ok) {
      throw await responseError(res, 'drive_update_failed');
    }
    const file = (await res.json()) as DriveFileMeta;
    if (!file.id) throw new DriveError('Google Drive update response had no file id.', 'drive_invalid_response');
    setFileId(file.id);
    return file;
  }

  async function downloadFile(fileId: string): Promise<SyncExport> {
    const res = await authedFetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`, { method: 'GET' });
    if (!res.ok) {
      throw await responseError(res, 'drive_download_failed');
    }
    const text = await res.text();
    return parseSyncExport(text);
  }

  return {
    get fileId(): string | undefined {
      return currentFileId;
    },

    findFile,

    async backup(store: Pick<SyncStore, 'export'>): Promise<DriveBackupResult> {
      const exported = await store.export();
      const json = JSON.stringify(exported, null, 2);
      const entryCount = Object.keys(exported.entries).length;

      let targetId = currentFileId;
      if (targetId === undefined) {
        const existing = await findFile();
        targetId = existing?.id;
      }

      if (targetId !== undefined) {
        const updated = await updateFile(targetId, json);
        if (updated !== undefined) {
          return { file: updated, action: 'updated', entryCount, exportedAt: exported.exportedAt };
        }
        // File was deleted or trashed by the user in Drive; create a fresh visible file.
        currentFileId = undefined;
      }

      const created = await createFile(json);
      return { file: created, action: 'created', entryCount, exportedAt: exported.exportedAt };
    },

    async restore(
      store: Pick<SyncStore, 'import'>,
      restoreOptions: { mode?: 'merge' | 'replace' } = {},
    ): Promise<DriveRestoreResult> {
      let meta: DriveFileMeta | undefined;
      if (currentFileId !== undefined) {
        meta = { id: currentFileId, name: fileName };
      } else {
        meta = await findFile();
      }
      if (meta === undefined) {
        return { found: false, written: 0, skipped: 0 };
      }

      let backup: SyncExport;
      try {
        backup = await downloadFile(meta.id);
      } catch (error) {
        if (error instanceof DriveError && error.status === 404 && currentFileId !== undefined) {
          currentFileId = undefined;
          const retryMeta = await findFile();
          if (retryMeta === undefined) return { found: false, written: 0, skipped: 0 };
          meta = retryMeta;
          backup = await downloadFile(meta.id);
        } else {
          throw error;
        }
      }

      const result = await store.import(backup, { mode: restoreOptions.mode ?? 'merge' });
      return {
        found: true,
        file: meta,
        exportedAt: backup.exportedAt,
        written: result.written,
        skipped: result.skipped,
      };
    },

    clearToken(): void {
      options.tokenProvider.clearToken();
    },

    revokeToken(): Promise<void> {
      return options.tokenProvider.revokeToken();
    },
  };
}

async function responseError(res: Response, code: string): Promise<DriveError> {
  let detail = '';
  try {
    const text = await res.text();
    if (text) detail = `: ${text.slice(0, 300)}`;
  } catch {
    // Ignore body read failures; status code still identifies the error.
  }
  return new DriveError(`Google Drive request failed (${res.status})${detail}`, code, res.status);
}
