// Loads GA4 and Microsoft Clarity only after consent. Ported from oriz-in src/lib/consent.ts
// (applyConsentToAnalytics). PostHog is not loaded here: it runs on app pages only and the app starts it
// with onConsentChange().
import type { ConsentChoice } from './choice.js';

export interface AnalyticsConfig {
  /** GA4 measurement ID, for example G-XXXXXXXXXX. Empty means GA4 is never loaded. */
  readonly gaId?: string | undefined;
  /** Microsoft Clarity project ID. Empty means Clarity is never loaded. */
  readonly clarityId?: string | undefined;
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
  }
}

export const GA4_SCRIPT_ID = 'oriz-ga4-script';
export const CLARITY_SCRIPT_ID = 'oriz-clarity-script';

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
    if (!window.__orizGaLoaded) {
      window.__orizGaLoaded = true;
      loadScriptOnce(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`, GA4_SCRIPT_ID);
      window.gtag('js', new Date());
      window.gtag('config', gaId, { anonymize_ip: true });
    }
    window.gtag('consent', 'update', { analytics_storage: 'granted', ...DENIED_ADS });
    return;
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

/** Applies a choice: loads or revokes GA4 and Clarity. Safe to call more than once. */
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
}
