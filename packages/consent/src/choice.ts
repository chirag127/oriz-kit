// Stored consent choice. Ported from oriz-in src/lib/consent.ts; the storage key and event name are kept,
// so choices saved by the current oriz.in site stay valid after the switch to this package.

export interface ConsentChoice {
  readonly version: number;
  readonly updatedAt: string;
  /** Google Analytics 4. */
  readonly analytics: boolean;
  /** Microsoft Clarity. */
  readonly behaviour: boolean;
  /** Surveys and product analytics (PostHog, loaded from its CDN through AnalyticsConfig.posthog). */
  readonly surveys: boolean;
  /** The visitor asked not to see ads. */
  readonly adsOptOut: boolean;
}

export type ConsentFlags = Partial<Omit<ConsentChoice, 'version' | 'updatedAt'>>;

export const CONSENT_STORAGE_KEY = 'oriz_consent_v1';
export const CONSENT_VERSION = 1;
export const CONSENT_MAX_AGE_DAYS = 180;
/** CustomEvent dispatched on `document` after a choice is saved. `detail` is the ConsentChoice. */
export const CONSENT_EVENT = 'oriz:consent';
/** Event dispatched on `document` to show the banner again (a "Privacy choices" link or button). */
export const CONSENT_OPEN_EVENT = 'oriz:consent-open';

/** Asks the banner on this page to open with the stored choice filled in. */
export function openConsentBanner(doc: Document | undefined = globalThis.document): void {
  doc?.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}

export function createConsentChoice(partial: ConsentFlags, now: Date = new Date()): ConsentChoice {
  return {
    version: CONSENT_VERSION,
    updatedAt: now.toISOString(),
    analytics: Boolean(partial.analytics),
    behaviour: Boolean(partial.behaviour),
    surveys: Boolean(partial.surveys),
    adsOptOut: Boolean(partial.adsOptOut),
  };
}

export function isConsentExpired(choice: ConsentChoice, now: Date = new Date()): boolean {
  if (choice.version !== CONSENT_VERSION) {
    return true;
  }
  const timestamp = Date.parse(choice.updatedAt);
  if (Number.isNaN(timestamp)) {
    return true;
  }
  return now.getTime() - timestamp > CONSENT_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
}

export function parseStoredConsent(raw: string | null, now: Date = new Date()): ConsentChoice | null {
  if (!raw) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.version !== 'number' || typeof record.updatedAt !== 'string') {
    return null;
  }
  const choice: ConsentChoice = {
    version: record.version,
    updatedAt: record.updatedAt,
    analytics: record.analytics === true,
    behaviour: record.behaviour === true,
    surveys: record.surveys === true,
    adsOptOut: record.adsOptOut === true,
  };
  return isConsentExpired(choice, now) ? null : choice;
}

export function getSafeStorage(): Storage | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  try {
    return window.localStorage;
  } catch {
    // Storage access throws when the browser blocks site data.
    return undefined;
  }
}

export function readConsent(
  storage: Storage | undefined = getSafeStorage(),
  key: string = CONSENT_STORAGE_KEY,
): ConsentChoice | null {
  if (!storage) {
    return null;
  }
  try {
    return parseStoredConsent(storage.getItem(key));
  } catch {
    return null;
  }
}

/** Returns false when the choice could not be stored (blocked storage); the caller still applies it. */
export function writeConsent(
  choice: ConsentChoice,
  storage: Storage | undefined = getSafeStorage(),
  key: string = CONSENT_STORAGE_KEY,
): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(key, JSON.stringify(choice));
    return true;
  } catch {
    return false;
  }
}

export function hasGlobalPrivacyControl(nav: Navigator | undefined = globalThis.navigator): boolean {
  if (!nav) {
    return false;
  }
  return (nav as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

/**
 * Calls `callback` with the stored choice (if any) and again after every saved choice.
 * Use it to start app-only tools such as PostHog. Returns an unsubscribe function.
 */
export function onConsentChange(
  callback: (choice: ConsentChoice) => void,
  options: { readonly target?: Document; readonly storage?: Storage } = {},
): () => void {
  const target = options.target ?? (typeof document === 'undefined' ? undefined : document);
  const current = readConsent(options.storage ?? getSafeStorage());
  if (current) {
    callback(current);
  }
  if (!target) {
    return () => undefined;
  }
  const listener = (event: Event): void => {
    const detail = (event as CustomEvent<ConsentChoice>).detail;
    if (detail) {
      callback(detail);
    }
  };
  target.addEventListener(CONSENT_EVENT, listener);
  return () => target.removeEventListener(CONSENT_EVENT, listener);
}
