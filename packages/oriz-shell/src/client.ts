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

/** The banner is only useful when something waits for consent: PostHog, GA4 or ads. */
export function consentBannerNeeded(
  posthogKey: unknown,
  adsEnabled: unknown,
  adsClient: unknown,
  gaId?: unknown,
): boolean {
  return posthogConfigured(posthogKey) || ga4Configured(gaId) || adsConfigured(adsEnabled, adsClient);
}

// ---- GA4 with Consent Mode v2, basic mode (FR-86). Docs: https://developers.google.com/tag-platform/security/guides/consent
// Order: dataLayer and gtag stub, then `consent default` (all denied), and only after the visitor accepts:
// `consent update`, gtag.js, `js` and `config`. Before accept no request goes to Google at all.

export const GA4_SCRIPT_ID = 'oriz-ga4-script';

/** GA4 needs a measurement ID (PUBLIC_GA_ID) that starts with G-. */
export function ga4Configured(id: unknown): id is string {
  return typeof id === 'string' && /^G-[A-Z0-9]+$/.test(id.trim());
}

export function ga4ScriptUrl(id: string): string {
  return `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id.trim())}`;
}

type Ga4Window = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  __orizGa4?: { loaded: boolean };
};

const GA4_ADS_DENIED = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' } as const;

/** Create the gtag stub and set every consent signal to denied. Safe to call more than once. */
export function ga4SetDefaults(win: Window = window): void {
  const w = win as Ga4Window;
  if (w.__orizGa4) return;
  w.__orizGa4 = { loaded: false };
  w.dataLayer = w.dataLayer || [];
  // gtag.js reads the `arguments` object, not a plain array, so keep the classic stub shape.
  w.gtag =
    w.gtag ||
    function gtag() {
      // biome-ignore lint/complexity/noArguments: gtag.js expects the arguments object.
      w.dataLayer?.push(arguments);
    };
  w.gtag('consent', 'default', { ...GA4_ADS_DENIED, analytics_storage: 'denied', wait_for_update: 500 });
}

/**
 * Apply the stored consent choice (the `oriz_consent_v1` JSON) to GA4. Returns true when GA4 may run.
 * Accept grants analytics_storage only; ad signals stay denied (the banner has no separate ads choice for GA4).
 * Reject after a load denies analytics_storage and sets the `ga-disable-<ID>` flag so no more hits go out.
 */
export function ga4Apply(id: string, raw: string | null | undefined, win: Window = window): boolean {
  const w = win as Ga4Window;
  const gaId = id.trim();
  const allowed = analyticsConsentAllows(raw);
  const disableKey = `ga-disable-${gaId}`;
  if (!allowed) {
    if (w.__orizGa4 && w.gtag) {
      w.gtag('consent', 'update', { ...GA4_ADS_DENIED, analytics_storage: 'denied' });
      if (w.__orizGa4.loaded) (w as unknown as Record<string, unknown>)[disableKey] = true;
    }
    return false;
  }
  ga4SetDefaults(w);
  const state = w.__orizGa4 as { loaded: boolean };
  const gtag = w.gtag as (...args: unknown[]) => void;
  (w as unknown as Record<string, unknown>)[disableKey] = false;
  gtag('consent', 'update', { ...GA4_ADS_DENIED, analytics_storage: 'granted' });
  if (!state.loaded) {
    state.loaded = true;
    const doc = w.document;
    const s = doc.createElement('script');
    s.id = GA4_SCRIPT_ID;
    s.async = true;
    s.src = ga4ScriptUrl(gaId);
    doc.head.appendChild(s);
    gtag('js', new Date());
    gtag('config', gaId);
  }
  return true;
}

/** Same rule as the official snippet: https://us.i.posthog.com gives https://us-assets.i.posthog.com/static/array.js */
export function posthogScriptUrl(host: string): string {
  const h = host.trim().replace(/\/+$/, '');
  return `${h.replace(/^https:\/\/(us|eu)\.i\.posthog\.com$/, 'https://$1-assets.i.posthog.com')}/static/array.js`;
}
