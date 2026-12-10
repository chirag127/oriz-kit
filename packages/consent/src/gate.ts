// Loads GA4, Microsoft Clarity and PostHog only after consent, and disables them again when consent is
// withdrawn. Ported from oriz-in src/lib/consent.ts (applyConsentToAnalytics). Framework-free.
// Cloudflare Web Analytics is cookieless and always on; the React <Analytics /> component renders it.
import type { ConsentChoice } from './choice.js';

export interface PostHogConfig {
  /** PostHog project API key (phc_...). */
  readonly key: string;
  /** PostHog API host, for example https://us.i.posthog.com or https://eu.i.posthog.com. */
  readonly host: string;
  /** Extra `posthog.init` options. `api_host` is always taken from `host`. */
  readonly options?: Readonly<Record<string, unknown>> | undefined;
}

export interface AnalyticsConfig {
  /** GA4 measurement ID, for example G-XXXXXXXXXX. Empty means GA4 is never loaded. */
  readonly gaId?: string | undefined;
  /** Microsoft Clarity project ID. Empty means Clarity is never loaded. */
  readonly clarityId?: string | undefined;
  /** PostHog project. Missing means PostHog is never loaded. Loads from the PostHog CDN, not npm. */
  readonly posthog?: PostHogConfig | undefined;
}

type GtagFn = (...args: unknown[]) => void;
type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: GtagFn;
    clarity?: ClarityFn;
    __orizGaLoaded?: boolean;
    __orizClarityLoaded?: boolean;
    __orizPosthogLoaded?: boolean;
  }
}

export const GA4_SCRIPT_ID = 'oriz-ga4-script';
export const CLARITY_SCRIPT_ID = 'oriz-clarity-script';
export const POSTHOG_SCRIPT_ID = 'oriz-posthog-script';
export const CLOUDFLARE_BEACON_URL = 'https://static.cloudflareinsights.com/beacon.min.js';

const DENIED_ADS = {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
} as const;

export function clearCookiesByPrefix(prefixes: readonly string[], doc: Document = document): void {
  const host = doc.location?.hostname ?? '';
  const domains = host ? ['', `; domain=${host}`, `; domain=.${host}`] : [''];
  for (const raw of doc.cookie.split(';')) {
    const name = raw.split('=')[0]?.trim();
    if (!name || !prefixes.some((prefix) => name.startsWith(prefix))) {
      continue;
    }
    for (const domainAttr of domains) {
      doc.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domainAttr}`;
    }
  }
}

export function loadScriptOnce(src: string, id: string, doc: Document = document): HTMLScriptElement {
  const existing = doc.getElementById(id);
  if (existing instanceof HTMLScriptElement) {
    return existing;
  }
  const script = doc.createElement('script');
  script.id = id;
  script.async = true;
  script.src = src;
  doc.head.appendChild(script);
  return script;
}

/** Window flag that GA4 honours to stop sending hits: https://developers.google.com/analytics/devguides/collection/ga4/disable-analytics */
export function ga4DisableKey(gaId: string): string {
  return `ga-disable-${gaId}`;
}

function setWindowFlag(key: string, value: boolean): void {
  (window as unknown as Record<string, unknown>)[key] = value;
}

function applyGa4(choice: ConsentChoice, gaId: string): void {
  if (choice.analytics) {
    window.dataLayer = window.dataLayer || [];
    // gtag.js reads the `arguments` object, not a plain array, so keep the classic stub shape.
    window.gtag =
      window.gtag ||
      function gtag() {
        // biome-ignore lint/complexity/noArguments: gtag.js expects the arguments object.
        window.dataLayer?.push(arguments);
      };
    setWindowFlag(ga4DisableKey(gaId), false);
    const firstLoad = !window.__orizGaLoaded;
    if (firstLoad) {
      window.__orizGaLoaded = true;
      // Consent Mode v2: every signal starts denied, then the visitor's choice updates it.
      window.gtag('consent', 'default', { ...DENIED_ADS, analytics_storage: 'denied', wait_for_update: 500 });
    }
    window.gtag('consent', 'update', { analytics_storage: 'granted', ...DENIED_ADS });
    if (firstLoad) {
      loadScriptOnce(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`, GA4_SCRIPT_ID);
      window.gtag('js', new Date());
      window.gtag('config', gaId, { anonymize_ip: true });
    }
    return;
  }
  if (window.__orizGaLoaded) {
    setWindowFlag(ga4DisableKey(gaId), true);
  }
  window.gtag?.('consent', 'update', { analytics_storage: 'denied', ...DENIED_ADS });
  clearCookiesByPrefix(['_ga', '_gid', '_gat']);
}

function applyClarity(choice: ConsentChoice, clarityId: string): void {
  if (choice.behaviour) {
    if (!window.__orizClarityLoaded) {
      window.__orizClarityLoaded = true;
      if (!window.clarity) {
        const stub: ClarityFn = (...args: unknown[]) => {
          stub.q = stub.q || [];
          stub.q.push(args);
        };
        window.clarity = stub;
      }
      loadScriptOnce(`https://www.clarity.ms/tag/${encodeURIComponent(clarityId)}`, CLARITY_SCRIPT_ID);
    }
    // Clarity Consent API v2: https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-consent-api-v2
    window.clarity?.('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
    return;
  }
  // consent(false) erases Clarity cookies and stops tracking until consent is given again.
  window.clarity?.('consent', false);
  clearCookiesByPrefix(['_clck', '_clsk']);
}

// Method stubs from the official PostHog web snippet (https://posthog.com/docs/libraries/js). Calls made
// before array.js arrives are queued on the stub array and replayed by PostHog once it loads.
const POSTHOG_STUB_METHODS = [
  'capture',
  'identify',
  'alias',
  'register',
  'register_once',
  'unregister',
  'reset',
  'set_config',
  'setPersonProperties',
  'group',
  'opt_in_capturing',
  'opt_out_capturing',
  'has_opted_in_capturing',
  'has_opted_out_capturing',
  'startSessionRecording',
  'stopSessionRecording',
  'getFeatureFlag',
  'isFeatureEnabled',
  'onFeatureFlags',
  'reloadFeatureFlags',
] as const;

type PostHogStub = unknown[] & { _i: unknown[]; __SV: number } & Record<string, unknown>;

interface PostHogWindow {
  posthog?: unknown;
}

/** Same rule as the official snippet: https://us.i.posthog.com -> https://us-assets.i.posthog.com/static/array.js */
export function posthogScriptUrl(host: string): string {
  return `${host.replace(/\/+$/, '').replace('.i.posthog.com', '-assets.i.posthog.com')}/static/array.js`;
}

function createPostHogStub(): PostHogStub {
  const stub = [] as unknown as PostHogStub;
  stub._i = [];
  stub.__SV = 1;
  for (const method of POSTHOG_STUB_METHODS) {
    stub[method] = (...args: unknown[]) => {
      stub.push([method, ...args]);
    };
  }
  return stub;
}

function callPostHog(method: string): void {
  const instance = (window as unknown as PostHogWindow).posthog as Record<string, unknown> | undefined;
  const fn = instance?.[method];
  if (typeof fn === 'function') {
    fn.call(instance);
  }
}

function applyPostHog(choice: ConsentChoice, config: PostHogConfig): void {
  const win = window as unknown as PostHogWindow;
  if (choice.surveys) {
    if (!window.__orizPosthogLoaded) {
      window.__orizPosthogLoaded = true;
      if (!win.posthog) {
        win.posthog = createPostHogStub();
      }
      const userLoaded = config.options?.loaded;
      const initOptions = {
        person_profiles: 'identified_only',
        ...config.options,
        api_host: config.host,
        // A visitor who rejected earlier is stored as opted out by PostHog itself; consent now says yes.
        loaded: (instance: { has_opted_out_capturing?: () => boolean; opt_in_capturing?: () => void }) => {
          if (instance.has_opted_out_capturing?.()) {
            instance.opt_in_capturing?.();
          }
          if (typeof userLoaded === 'function') {
            userLoaded(instance);
          }
        },
      };
      const stub = win.posthog as Partial<PostHogStub>;
      if (Array.isArray(stub._i)) {
        stub._i.push([config.key, initOptions, undefined]);
      }
      const script = loadScriptOnce(posthogScriptUrl(config.host), POSTHOG_SCRIPT_ID);
      script.crossOrigin = 'anonymous';
      return;
    }
    callPostHog('opt_in_capturing');
    return;
  }
  if (window.__orizPosthogLoaded) {
    callPostHog('opt_out_capturing');
  }
  clearCookiesByPrefix(['ph_']);
}

/** Applies a choice: loads or revokes GA4, Clarity and PostHog. Safe to call more than once. */
export function applyConsent(choice: ConsentChoice, config: AnalyticsConfig): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (config.gaId) {
    applyGa4(choice, config.gaId);
  }
  if (config.clarityId) {
    applyClarity(choice, config.clarityId);
  }
  if (config.posthog?.key && config.posthog.host) {
    applyPostHog(choice, config.posthog);
  }
}

/** True when at least one optional service is configured, so the banner has something to ask about. */
export function needsConsentBanner(config: AnalyticsConfig): boolean {
  return Boolean(config.gaId || config.clarityId || (config.posthog?.key && config.posthog.host));
}
