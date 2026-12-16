export type ThemeChoice = 'light' | 'dark' | 'system';

const KEY = 'theme';

/** Read the stored theme choice. Missing or blocked storage means "system". */
export function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Store the choice. "system" removes the key so the OS setting wins. */
export function writeTheme(choice: ThemeChoice): void {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
}

export function resolveDark(choice: ThemeChoice, systemDark: boolean): boolean {
  return choice === 'dark' || (choice === 'system' && systemDark);
}

export function applyTheme(root: HTMLElement, choice: ThemeChoice, systemDark: boolean): void {
  root.classList.toggle('dark', resolveDark(choice, systemDark));
}

/** Indexes of labels that contain every word of the query, in order of the input list. */
export function filterPalette(labels: readonly string[], query: string): number[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const out: number[] = [];
  labels.forEach((label, i) => {
    const l = label.toLowerCase();
    if (words.every((w) => l.includes(w))) out.push(i);
  });
  return out;
}

// ---- Ads (FR-87). Ads stay off unless PUBLIC_ADS_ENABLED=true, PUBLIC_ADSENSE_CLIENT is set and the visitor consented.

export const ADS_CONSENT_KEY = 'oriz_consent_v1';
const ADS_CONSENT_VERSION = 1;
const ADS_CONSENT_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

/** Build time check: render the slot markup only when the flag is exactly "true" or "1" and a client ID is set. */
export function adsConfigured(enabled: unknown, client: unknown): boolean {
  const on = enabled === true || enabled === 'true' || enabled === '1';
  return on && typeof client === 'string' && /^ca-pub-\d+$/.test(client.trim());
}

/**
 * Run time check on the stored consent value (the `oriz_consent_v1` JSON written by @chirag127/consent).
 * No choice, a stale choice, bad JSON or an ads opt-out all mean "do not load ads".
 */
export function adsConsentAllows(raw: string | null | undefined, now: number = Date.now()): boolean {
  if (!raw) return false;
  try {
    const c = JSON.parse(raw) as { version?: unknown; updatedAt?: unknown; adsOptOut?: unknown };
    if (c.version !== ADS_CONSENT_VERSION || typeof c.updatedAt !== 'string') return false;
    const at = Date.parse(c.updatedAt);
    if (Number.isNaN(at) || now - at > ADS_CONSENT_MAX_AGE_MS) return false;
    return c.adsOptOut === false;
  } catch {
    return false;
  }
}

/** CSS selector for areas where no ad may render: tool sections and anything marked `data-oriz-tool`. */
export const AD_FORBIDDEN_AREA = '[data-oriz-tool], [role="application"], form, dialog';

export function adsScriptUrl(client: string): string {
  return `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
}

// ---- Analytics and consent (FR-85, FR-86). Cloudflare Web Analytics is anonymous and cookieless.
// PostHog loads only after the visitor accepts, and only if a key is set. Nothing loads before a choice.

export const CONSENT_EVENT = 'oriz:consent';
export const CONSENT_OPEN_EVENT = 'oriz:consent-open';
export const CF_BEACON_URL = 'https://static.cloudflareinsights.com/beacon.min.js';
export const POSTHOG_DEFAULT_HOST = 'https://us.i.posthog.com';

export interface StoredConsent {
  version: number;
  updatedAt: string;
  analytics: boolean;
  behaviour: boolean;
  surveys: boolean;
  adsOptOut: boolean;
}

/** Same JSON shape as @chirag127/consent, so one stored choice serves the banner, ads and analytics. */
export function buildConsent(accepted: boolean, now: Date = new Date()): StoredConsent {
  return {
    version: ADS_CONSENT_VERSION,
    updatedAt: now.toISOString(),
    analytics: accepted,
    behaviour: false,
    surveys: accepted,
    adsOptOut: !accepted,
  };
}

/** Parse the stored choice. Bad JSON, a wrong version or a stale choice means "no choice yet". */
export function readConsent(raw: string | null | undefined, now: number = Date.now()): StoredConsent | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Partial<StoredConsent>;
    if (c.version !== ADS_CONSENT_VERSION || typeof c.updatedAt !== 'string') return null;
    const at = Date.parse(c.updatedAt);
    if (Number.isNaN(at) || now - at > ADS_CONSENT_MAX_AGE_MS) return null;
    return {
      version: c.version,
      updatedAt: c.updatedAt,
      analytics: c.analytics === true,
      behaviour: c.behaviour === true,
      surveys: c.surveys === true,
      adsOptOut: c.adsOptOut !== false,
    };
  } catch {
    return null;
  }
}

/** True only when a fresh stored choice accepted analytics. */
export function analyticsConsentAllows(raw: string | null | undefined, now: number = Date.now()): boolean {
  return readConsent(raw, now)?.analytics === true;
}

/** Cloudflare Web Analytics needs a non-empty token (PUBLIC_CF_BEACON). */
export function cfBeaconConfigured(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{8,}$/.test(token.trim());
}

/** PostHog needs a project key (PUBLIC_POSTHOG_KEY) that starts with phc_. */
export function posthogConfigured(key: unknown): key is string {
  return typeof key === 'string' && /^phc_[A-Za-z0-9]+$/.test(key.trim());
}

/** The banner is only useful when something waits for consent: PostHog or ads. */
export function consentBannerNeeded(posthogKey: unknown, adsEnabled: unknown, adsClient: unknown): boolean {
  return posthogConfigured(posthogKey) || adsConfigured(adsEnabled, adsClient);
}

/** Same rule as the official snippet: https://us.i.posthog.com gives https://us-assets.i.posthog.com/static/array.js */
export function posthogScriptUrl(host: string): string {
  const h = host.trim().replace(/\/+$/, '');
  return `${h.replace(/^https:\/\/(us|eu)\.i\.posthog\.com$/, 'https://$1-assets.i.posthog.com')}/static/array.js`;
}
