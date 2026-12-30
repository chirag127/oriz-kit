// Settings, usage counts and consent for @chirag127/oriz-ai, kept in localStorage (plain text, as the owner chose)
// and optionally synced through a `SyncStore` from @chirag127/sync when the user is signed in.

import {
  type ByokId,
  type ChainConfig,
  isByokId,
  isProviderId,
  normalizeOrder,
  type Privacy,
  type ProviderId,
} from '@chirag127/oriz-ai';
import { providerGroup, sortByGroup } from './groups.js';

export const SETTINGS_KEY = 'oz-ai:settings';
export const USAGE_KEY = 'oz-ai:usage';
export const CONSENT_KEY = 'oz-ai:consent';
/** The key used in the sync store (it must match the @chirag127/sync key pattern). */
export const SYNC_KEY = 'ai-settings';
export const AI_CONSENT_VERSION = 1;
/** Fired on `window` when consent changes in this tab. */
export const AI_CONSENT_EVENT = 'oz-ai:consent';
/**
 * Settings schema. 2 added gpt4free, GrexLabs, Ollama, timeouts, retries, privacy per feature and download rules.
 * 3 sorts the try order by provider group and adds `keysFirst`.
 */
export const SETTINGS_SCHEMA = 3;
/** The `format` field of an exported settings file. */
export const SETTINGS_EXPORT_FORMAT = 'oz-ai-settings';

/** Rules for on-device model downloads. A download always needs a tap; these rules can block it further. */
export interface DownloadRules {
  /** Above this size (MB) a download is blocked on a cellular connection. */
  wifiOnlyAboveMb: number;
  /** Never download a model larger than this (MB). */
  maxMb: number;
  /** Offer on-device model downloads on phones. */
  allowOnPhones: boolean;
}

export const DEFAULT_DOWNLOAD_RULES: Readonly<DownloadRules> = { wifiOnlyAboveMb: 50, maxMb: 500, allowOnPhones: true };

export interface AiSettings extends ChainConfig {
  order: ProviderId[];
  enabled: Partial<Record<ProviderId, boolean>>;
  keys: Partial<Record<ByokId, string>>;
  models: Partial<Record<ProviderId, string>>;
  customUrl: string;
  /** Base URL of the user's local Ollama server. Empty means `http://localhost:11434`. */
  ollamaUrl: string;
  /** First-byte timeout per provider, in ms. */
  timeouts: Partial<Record<ProviderId, number>>;
  /** Retries per provider on timeouts, network errors and 5xx (0 to 5). */
  retries: Partial<Record<ProviderId, number>>;
  /** Privacy level chosen per app feature id (for example `headline` or `alt-text`). */
  featurePrivacy: Record<string, Privacy>;
  /** Ask every AI service to answer in English. */
  english: boolean;
  /** Try the user's own keys before the free services. */
  keysFirst: boolean;
  downloads: DownloadRules;
  schema: number;
  /** Milliseconds since the epoch. The newer copy wins when syncing. 0 means never changed. */
  updatedAt: number;
}

export function defaultSettings(): AiSettings {
  return {
    order: sortByGroup(normalizeOrder([]), false),
    enabled: {},
    keys: {},
    models: {},
    customUrl: '',
    ollamaUrl: '',
    timeouts: {},
    retries: {},
    featurePrivacy: {},
    english: true,
    keysFirst: false,
    downloads: { ...DEFAULT_DOWNLOAD_RULES },
    schema: SETTINGS_SCHEMA,
    updatedAt: 0,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const PRIVACY_LEVELS: readonly Privacy[] = ['any', 'no-log', 'local'];
export const isPrivacy = (v: unknown): v is Privacy => PRIVACY_LEVELS.includes(v as Privacy);
const FEATURE_ID = /^[\w.-]{1,64}$/;
const MAX_TIMEOUT_MS = 300_000;

const G4F_IDS: readonly ProviderId[] = ['g4f', 'g4f-oss', 'g4f-nvidia', 'g4f-groq', 'g4f-community'];
const V2_IDS: readonly ProviderId[] = [...G4F_IDS, 'grexlabs', 'ollama'];

/**
 * Schema 1 orders did not know the gpt4free tiers, GrexLabs or Ollama. Place them the way the new default does,
 * relative to the user's own order: gpt4free right before Pollinations, GrexLabs right after it, Ollama after LLM7.
 */
export function migrateOrder(order: readonly unknown[], schema: number): unknown[] {
  if (schema >= 2) return [...order];
  const out = order.filter((id): id is ProviderId => isProviderId(id) && !V2_IDS.includes(id));
  const insert = (anchor: ProviderId, ids: readonly ProviderId[], after: boolean) => {
    const at = out.indexOf(anchor);
    if (at >= 0) out.splice(after ? at + 1 : at, 0, ...ids);
  };
  insert('pollinations', G4F_IDS, false);
  insert('pollinations', ['grexlabs'], true);
  insert('llm7', ['ollama'], true);
  return out;
}

function clampNumber(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

/** Reads any stored, synced or imported value into valid settings. Unknown providers and wrong types are dropped. */
export function parseSettings(raw: unknown): AiSettings {
  const base = defaultSettings();
  if (!isRecord(raw)) return base;
  const schema = typeof raw.schema === 'number' ? raw.schema : 1;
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
  const timeouts: AiSettings['timeouts'] = {};
  if (isRecord(raw.timeouts)) {
    for (const [id, ms] of Object.entries(raw.timeouts))
      if (isProviderId(id) && typeof ms === 'number' && Number.isFinite(ms) && ms > 0)
        timeouts[id] = Math.min(MAX_TIMEOUT_MS, Math.round(ms));
  }
  const retries: AiSettings['retries'] = {};
  if (isRecord(raw.retries)) {
    for (const [id, n] of Object.entries(raw.retries))
      if (isProviderId(id) && typeof n === 'number' && Number.isFinite(n))
        retries[id] = Math.min(5, Math.max(0, Math.floor(n)));
  }
  const featurePrivacy: AiSettings['featurePrivacy'] = {};
  if (isRecord(raw.featurePrivacy)) {
    for (const [id, level] of Object.entries(raw.featurePrivacy))
      if (FEATURE_ID.test(id) && isPrivacy(level)) featurePrivacy[id] = level;
  }
  const d = isRecord(raw.downloads) ? raw.downloads : {};
  const order = normalizeOrder(migrateOrder(Array.isArray(raw.order) ? raw.order : [], schema));
  // Schema 3 sorts the order by group. Anyone who put one of their own keys first before that keeps it first.
  const savedFirst = Array.isArray(raw.order) ? raw.order.find(isProviderId) : undefined;
  const keysFirst =
    schema >= 3 ? raw.keysFirst === true : savedFirst !== undefined && providerGroup(savedFirst) === 'keys';
  return {
    order: sortByGroup(order, keysFirst),
    enabled,
    keys,
    models,
    customUrl: typeof raw.customUrl === 'string' ? raw.customUrl : '',
    ollamaUrl: typeof raw.ollamaUrl === 'string' ? raw.ollamaUrl : '',
    timeouts,
    retries,
    featurePrivacy,
    english: typeof raw.english === 'boolean' ? raw.english : true,
    keysFirst,
    downloads: {
      wifiOnlyAboveMb: clampNumber(d.wifiOnlyAboveMb, 0, 100_000, DEFAULT_DOWNLOAD_RULES.wifiOnlyAboveMb),
      maxMb: clampNumber(d.maxMb, 0, 100_000, DEFAULT_DOWNLOAD_RULES.maxMb),
      allowOnPhones: typeof d.allowOnPhones === 'boolean' ? d.allowOnPhones : DEFAULT_DOWNLOAD_RULES.allowOnPhones,
    },
    schema: SETTINGS_SCHEMA,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
  };
}

/** The settings as a JSON file. Keys are left out unless `includeKeys` is true (sync always includes them). */
export function exportSettings(settings: AiSettings, opts: { includeKeys?: boolean } = {}): string {
  const { updatedAt: _updatedAt, keys, ...rest } = settings;
  const data = opts.includeKeys ? { ...rest, keys } : rest;
  return JSON.stringify({ format: SETTINGS_EXPORT_FORMAT, version: SETTINGS_SCHEMA, settings: data }, null, 2);
}

/**
 * Reads an exported settings file (or a plain settings object) into a patch. Keys are part of the patch only when
 * the file has them, so importing a file without keys keeps the keys on this device. Throws on invalid input.
 */
export function parseSettingsImport(text: string): SettingsPatch {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('This is not a valid settings file (JSON).');
  }
  const raw = isRecord(json) && json.format === SETTINGS_EXPORT_FORMAT ? json.settings : json;
  if (!isRecord(raw)) throw new Error('This is not an AI settings file.');
  const { updatedAt: _u, schema: _s, ...parsed } = parseSettings({ schema: SETTINGS_SCHEMA, ...raw });
  if (!isRecord(raw.keys)) {
    const { keys: _k, ...withoutKeys } = parsed;
    return withoutKeys;
  }
  return parsed;
}

const PRIVACY_RANK: Record<Privacy, number> = { any: 0, 'no-log': 1, local: 2 };

/** The strictest of the given privacy levels (`local` beats `no-log` beats `any`). */
export function strictestPrivacy(...levels: Array<Privacy | undefined>): Privacy {
  let out: Privacy = 'any';
  for (const level of levels) if (level && PRIVACY_RANK[level] > PRIVACY_RANK[out]) out = level;
  return out;
}

/** The privacy level for an app feature: the user's choice, never looser than the app's floor. */
export function privacyFor(settings: Pick<AiSettings, 'featurePrivacy'>, feature: string, floor?: Privacy): Privacy {
  return strictestPrivacy(settings.featurePrivacy[feature], floor);
}

export interface DownloadEnv {
  saveData?: boolean;
  /** `navigator.connection.type`, for example `wifi` or `cellular` (Android only). */
  connectionType?: string;
  phone?: boolean;
}

export interface DownloadCheck {
  allowed: boolean;
  /** Why the download is blocked. */
  reason?: string;
  /** Shown next to an allowed download. */
  warning?: string;
}

type NavLike = {
  connection?: { saveData?: boolean; type?: string };
  userAgent?: string;
  userAgentData?: { mobile?: boolean };
};

/** Reads the connection type, Data Saver and phone hints from the browser. */
export function readDownloadEnv(nav: unknown = globalThis.navigator): DownloadEnv {
  const n = (nav ?? {}) as NavLike;
  return {
    saveData: n.connection?.saveData === true,
    connectionType: n.connection?.type,
    phone: n.userAgentData?.mobile ?? /Android|iPhone|iPad|Mobile/i.test(n.userAgent ?? ''),
  };
}

/** Applies the user's download rules to one model download. */
export function checkDownload(
  bytes: number,
  rules: DownloadRules,
  env: DownloadEnv = readDownloadEnv(),
): DownloadCheck {
  const mb = bytes / 1_000_000;
  if (mb > rules.maxMb) return { allowed: false, reason: `This model is larger than your limit of ${rules.maxMb} MB.` };
  if (env.phone && !rules.allowOnPhones) return { allowed: false, reason: 'Model downloads are turned off on phones.' };
  if (env.connectionType === 'cellular' && mb > rules.wifiOnlyAboveMb)
    return { allowed: false, reason: `Connect to Wi-Fi to download models above ${rules.wifiOnlyAboveMb} MB.` };
  if (env.saveData) return { allowed: true, warning: 'Data Saver is on.' };
  return { allowed: true };
}

/** The structural part of `SyncStore` from @chirag127/sync that this package uses. */
export interface SettingsSync {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): void;
  subscribe<T = unknown>(key: string, listener: (value: T | undefined) => void): () => void;
}

export type SettingsPatch = Partial<Omit<AiSettings, 'updatedAt' | 'schema'>>;

export interface AiSettingsStore {
  get(): AiSettings;
  update(patch: SettingsPatch): void;
  /** Back to the defaults: order, switches, keys, models, URLs, timeouts, retries and rules. Usage counts are cleared too. */
  reset(): void;
  subscribe(listener: () => void): () => void;
  /** Starts syncing with a signed-in user's sync store. The newer copy wins. Returns a stop function. */
  connectSync(sync: SettingsSync): () => void;
  /** Adds one answer for the provider to today's local count. */
  recordUsage(provider: ProviderId): void;
  /** Answers per provider for the local day of `now` (default today). */
  usageOn(day?: string): Partial<Record<ProviderId, number>>;
  /** The settings as a JSON file (keys left out unless `includeKeys`). */
  exportJson(opts?: { includeKeys?: boolean }): string;
  /** Applies an exported settings file. Throws on invalid input. */
  importJson(text: string): void;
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
  const update = (patch: SettingsPatch) => {
    const next = parseSettings({ ...settings, ...patch, updatedAt: Math.max(now(), settings.updatedAt + 1) });
    apply(next, true);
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
    update,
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
    exportJson: (o) => exportSettings(settings, o),
    importJson(text) {
      update(parseSettingsImport(text));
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

/** Moves `id` one visible step up (-1) or down (+1). Hidden providers keep their places. Pass a group's members as `visible` to move inside that group. */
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
