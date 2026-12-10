// Settings, usage counts and consent for @chirag127/oz-ai, kept in localStorage (plain text, as the owner chose)
// and optionally synced through a `SyncStore` from @chirag127/sync when the user is signed in.

import {
  type ByokId,
  type ChainConfig,
  isByokId,
  isProviderId,
  normalizeOrder,
  type ProviderId,
} from '@chirag127/oz-ai';

export const SETTINGS_KEY = 'oz-ai:settings';
export const USAGE_KEY = 'oz-ai:usage';
export const CONSENT_KEY = 'oz-ai:consent';
/** The key used in the sync store (it must match the @chirag127/sync key pattern). */
export const SYNC_KEY = 'ai-settings';
export const AI_CONSENT_VERSION = 1;
/** Fired on `window` when consent changes in this tab. */
export const AI_CONSENT_EVENT = 'oz-ai:consent';

export interface AiSettings extends ChainConfig {
  order: ProviderId[];
  enabled: Partial<Record<ProviderId, boolean>>;
  keys: Partial<Record<ByokId, string>>;
  models: Partial<Record<ProviderId, string>>;
  customUrl: string;
  /** Milliseconds since the epoch. The newer copy wins when syncing. 0 means never changed. */
  updatedAt: number;
}

export function defaultSettings(): AiSettings {
  return { order: normalizeOrder([]), enabled: {}, keys: {}, models: {}, customUrl: '', updatedAt: 0 };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reads any stored or synced value into valid settings. Unknown providers and wrong types are dropped. */
export function parseSettings(raw: unknown): AiSettings {
  const base = defaultSettings();
  if (!isRecord(raw)) return base;
  const enabled: AiSettings['enabled'] = {};
  if (isRecord(raw.enabled)) {
    for (const [id, on] of Object.entries(raw.enabled))
      if (isProviderId(id) && typeof on === 'boolean') enabled[id] = on;
  }
  const keys: AiSettings['keys'] = {};
  if (isRecord(raw.keys)) {
    for (const [id, key] of Object.entries(raw.keys))
      if (isByokId(id) && typeof key === 'string' && key) keys[id] = key;
  }
  const models: AiSettings['models'] = {};
  if (isRecord(raw.models)) {
    for (const [id, m] of Object.entries(raw.models))
      if (isProviderId(id) && typeof m === 'string' && m) models[id] = m;
  }
  return {
    order: normalizeOrder(Array.isArray(raw.order) ? raw.order : []),
    enabled,
    keys,
    models,
    customUrl: typeof raw.customUrl === 'string' ? raw.customUrl : '',
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
  };
}

/** The structural part of `SyncStore` from @chirag127/sync that this package uses. */
export interface SettingsSync {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): void;
  subscribe<T = unknown>(key: string, listener: (value: T | undefined) => void): () => void;
}

export type SettingsPatch = Partial<Omit<AiSettings, 'updatedAt'>>;

export interface AiSettingsStore {
  get(): AiSettings;
  update(patch: SettingsPatch): void;
  /** Back to the defaults: order, switches, keys, models and the custom URL. Usage counts are cleared too. */
  reset(): void;
  subscribe(listener: () => void): () => void;
  /** Starts syncing with a signed-in user's sync store. The newer copy wins. Returns a stop function. */
  connectSync(sync: SettingsSync): () => void;
  /** Adds one answer for the provider to today's local count. */
  recordUsage(provider: ProviderId): void;
  /** Answers per provider for the local day of `now` (default today). */
  usageOn(day?: string): Partial<Record<ProviderId, number>>;
  readonly storage: Storage | undefined;
}

export interface AiSettingsStoreOptions {
  /** Defaults to `localStorage`. `null` keeps everything in memory. */
  storage?: Storage | null;
  now?: () => number;
}

function defaultLocal(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function readJson(storage: Storage | undefined, key: string): unknown {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

function writeJson(storage: Storage | undefined, key: string, value: unknown): void {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the in-memory copy still works for this page.
  }
}

/** The local calendar day, `YYYY-MM-DD`. Usage resets at local midnight. */
export function localDay(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type Usage = Record<string, Partial<Record<ProviderId, number>>>;
const USAGE_DAYS_KEPT = 31;

export function createAiSettingsStore(opts: AiSettingsStoreOptions = {}): AiSettingsStore {
  const storage = opts.storage === null ? undefined : (opts.storage ?? defaultLocal());
  const now = opts.now ?? Date.now;
  let settings = parseSettings(readJson(storage, SETTINGS_KEY));
  const listeners = new Set<() => void>();
  let sync: SettingsSync | undefined;

  const emit = () => {
    for (const l of listeners) l();
  };
  const apply = (next: AiSettings, push: boolean) => {
    settings = next;
    writeJson(storage, SETTINGS_KEY, settings);
    if (push) sync?.set(SYNC_KEY, settings);
    emit();
  };

  // Another tab on the same origin changed the settings.
  if (typeof window !== 'undefined' && storage) {
    window.addEventListener('storage', (e) => {
      if (e.key !== SETTINGS_KEY) return;
      settings = parseSettings(readJson(storage, SETTINGS_KEY));
      emit();
    });
  }

  return {
    storage,
    get: () => settings,
    update(patch) {
      const next = parseSettings({ ...settings, ...patch, updatedAt: Math.max(now(), settings.updatedAt + 1) });
      apply(next, true);
    },
    reset() {
      apply({ ...defaultSettings(), updatedAt: Math.max(now(), settings.updatedAt + 1) }, true);
      try {
        storage?.removeItem(USAGE_KEY);
      } catch {
        // Ignore blocked storage.
      }
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    connectSync(next) {
      sync = next;
      let stopped = false;
      const take = (raw: unknown) => {
        if (stopped || raw === undefined) return;
        const remote = parseSettings(raw);
        if (remote.updatedAt > settings.updatedAt) apply(remote, false);
      };
      void next
        .get(SYNC_KEY)
        .then((raw) => {
          if (stopped) return;
          const remote = raw === undefined ? undefined : parseSettings(raw);
          if (remote && remote.updatedAt > settings.updatedAt) apply(remote, false);
          else if (settings.updatedAt > (remote?.updatedAt ?? -1)) next.set(SYNC_KEY, settings);
        })
        .catch(() => undefined);
      const unsubscribe = next.subscribe(SYNC_KEY, take);
      return () => {
        stopped = true;
        unsubscribe();
        if (sync === next) sync = undefined;
      };
    },
    recordUsage(provider) {
      const usage = (readJson(storage, USAGE_KEY) ?? {}) as Usage;
      const day = localDay(now());
      const today = usage[day] ?? {};
      today[provider] = (today[provider] ?? 0) + 1;
      usage[day] = today;
      const kept = Object.keys(usage).sort().slice(-USAGE_DAYS_KEPT);
      writeJson(storage, USAGE_KEY, Object.fromEntries(kept.map((d) => [d, usage[d]])));
      emit();
    },
    usageOn(day = localDay(now())) {
      const usage = readJson(storage, USAGE_KEY);
      const entry = isRecord(usage) ? usage[day] : undefined;
      return isRecord(entry) ? (entry as Partial<Record<ProviderId, number>>) : {};
    },
  };
}

/** Free-tier daily limits shown in the usage meter. The providers' own consoles are the source of truth. */
export const DAILY_LIMITS: Partial<Record<ProviderId, number>> = { openrouter: 50, groq: 1000 };

// ---------- Consent: once per device, shared by every app on the same origin ----------

export interface AiConsent {
  granted: boolean;
  at: number;
  version: number;
}

export function readAiConsent(storage: Storage | undefined = defaultLocal()): AiConsent | undefined {
  const raw = readJson(storage, CONSENT_KEY);
  if (!isRecord(raw) || typeof raw.granted !== 'boolean' || raw.version !== AI_CONSENT_VERSION) return undefined;
  return { granted: raw.granted, at: typeof raw.at === 'number' ? raw.at : 0, version: AI_CONSENT_VERSION };
}

export function writeAiConsent(
  granted: boolean,
  storage: Storage | undefined = defaultLocal(),
  now = Date.now(),
): void {
  writeJson(storage, CONSENT_KEY, { granted, at: now, version: AI_CONSENT_VERSION });
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(AI_CONSENT_EVENT, { detail: { granted } }));
}

export function clearAiConsent(storage: Storage | undefined = defaultLocal()): void {
  try {
    storage?.removeItem(CONSENT_KEY);
  } catch {
    // Ignore blocked storage.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(AI_CONSENT_EVENT, { detail: {} }));
}

export const hasAiConsent = (storage?: Storage): boolean => readAiConsent(storage)?.granted === true;

// ---------- Order helpers ----------

/** Moves `id` one visible step up (-1) or down (+1). Hidden providers keep their places. */
export function moveBy(order: readonly ProviderId[], id: ProviderId, delta: -1 | 1, visible: ReadonlySet<ProviderId>) {
  const next = [...order];
  const from = next.indexOf(id);
  if (from < 0) return next;
  let to = from + delta;
  while (to >= 0 && to < next.length && !visible.has(next[to] as ProviderId)) to += delta;
  if (to < 0 || to >= next.length) return next;
  next[from] = next[to] as ProviderId;
  next[to] = id;
  return next;
}

/** Moves `id` to the place of `target` (drag and drop). */
export function moveTo(order: readonly ProviderId[], id: ProviderId, target: ProviderId): ProviderId[] {
  const next = order.filter((x) => x !== id);
  const at = next.indexOf(target);
  if (at < 0 || id === target) return [...order];
  const from = order.indexOf(id);
  const to = order.indexOf(target);
  next.splice(from < to ? at + 1 : at, 0, id);
  return next;
}
