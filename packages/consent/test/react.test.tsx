// @vitest-environment happy-dom
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Analytics,
  CLARITY_SCRIPT_ID,
  CONSENT_STORAGE_KEY,
  ConsentBanner,
  ConsentSettingsButton,
  type ConsentState,
  createConsentChoice,
  GA4_SCRIPT_ID,
  ga4DisableKey,
  POSTHOG_SCRIPT_ID,
  readConsent,
  useConsent,
  writeConsent,
} from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const GA = 'G-TEST000000';
const CLARITY = 'clar1ty';
const POSTHOG = { key: 'phc_test', host: 'https://us.i.posthog.com' };
const CF = 'cf-token-123';

function App(): ReactElement {
  return (
    <>
      <Analytics cloudflareToken={CF} ga4Id={GA} clarityId={CLARITY} posthog={POSTHOG} />
      <ConsentBanner privacyHref="/privacy/" />
      <ConsentSettingsButton />
    </>
  );
}

let root: Root | undefined;
let container: HTMLElement;

function setGpc(value: boolean | undefined): void {
  Object.defineProperty(navigator, 'globalPrivacyControl', { value, configurable: true });
}

function resetWindow(): void {
  const win = window as unknown as Record<string, unknown>;
  for (const key of [
    'gtag',
    'clarity',
    'dataLayer',
    'posthog',
    '__orizGaLoaded',
    '__orizClarityLoaded',
    '__orizPosthogLoaded',
    ga4DisableKey(GA),
  ]) {
    delete win[key];
  }
}

beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  localStorage.clear();
  resetWindow();
  setGpc(undefined);
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
});

function mount(): void {
  act(() => {
    root = createRoot(container);
    root.render(<App />);
  });
}

const banner = (): HTMLElement => {
  const element = document.querySelector<HTMLElement>('[data-oriz-consent]');
  if (!element) throw new Error('banner missing');
  return element;
};
// A real browser focuses a button when it is clicked; happy-dom does not, so focus it first.
const click = (selector: string): void => {
  act(() => {
    const element = document.querySelector<HTMLElement>(selector);
    element?.focus();
    element?.click();
  });
};
const byId = (id: string): HTMLScriptElement | null => document.getElementById(id) as HTMLScriptElement | null;
const cfBeacon = (): HTMLScriptElement | null =>
  document.querySelector<HTMLScriptElement>('script[src="https://static.cloudflareinsights.com/beacon.min.js"]');
const posthogStub = (): unknown[] & { _i: unknown[][] } =>
  (window as unknown as { posthog: unknown[] & { _i: unknown[][] } }).posthog;

describe('static HTML (server render)', () => {
  it('has the Cloudflare beacon and a banner hidden by CSS until the head script marks the page, and nothing from GA4, Clarity or PostHog', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('src="https://static.cloudflareinsights.com/beacon.min.js"');
    expect(html).toContain('data-cf-beacon="{&quot;token&quot;:&quot;cf-token-123&quot;}"');
    expect(html).toMatch(/<section data-oriz-consent=""[^>]* aria-labelledby="[^"]+"/);
    expect(html).toContain('[data-oriz-consent]{display:none}');
    expect(html).toContain('href="/privacy/"');
    expect(html.toLowerCase()).not.toContain('googletagmanager');
    expect(html.toLowerCase()).not.toContain('clarity.ms');
    expect(html.toLowerCase()).not.toContain('posthog');
  });

  it('renders no beacon without a token', () => {
    expect(renderToStaticMarkup(<Analytics />)).toBe('');
  });
});

describe('Analytics and ConsentBanner in the browser', () => {
  it('loads no GA4, Clarity or PostHog script before consent and shows the banner', () => {
    mount();
    expect(banner().hidden).toBe(false);
    expect(byId(GA4_SCRIPT_ID)).toBeNull();
    expect(byId(CLARITY_SCRIPT_ID)).toBeNull();
    expect(byId(POSTHOG_SCRIPT_ID)).toBeNull();
    expect(cfBeacon()).not.toBeNull();
  });

  it('loads all three after Accept and hides the banner', () => {
    mount();
    click('[data-consent-accept]');
    expect(banner().hidden).toBe(true);
    expect(readConsent()).toMatchObject({ analytics: true, behaviour: true, surveys: true, adsOptOut: false });
    expect(byId(GA4_SCRIPT_ID)?.src).toBe(`https://www.googletagmanager.com/gtag/js?id=${GA}`);
    expect(byId(CLARITY_SCRIPT_ID)?.src).toBe(`https://www.clarity.ms/tag/${CLARITY}`);
    expect(byId(POSTHOG_SCRIPT_ID)?.src).toBe('https://us-assets.i.posthog.com/static/array.js');
    expect(posthogStub()._i[0]?.[0]).toBe('phc_test');
    expect(posthogStub()._i[0]?.[1]).toMatchObject({ api_host: 'https://us.i.posthog.com' });
    const gtagCalls = (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
    expect(gtagCalls[0]).toEqual([
      'consent',
      'default',
      {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied',
        wait_for_update: 500,
      },
    ]);
    expect(gtagCalls[1]).toEqual([
      'consent',
      'update',
      { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' },
    ]);
    expect(cfBeacon()).not.toBeNull();
  });

  it('disables all three after a later Reject from the settings button', () => {
    mount();
    click('[data-consent-accept]');
    click('[data-consent-open]');
    expect(banner().hidden).toBe(false);
    expect(document.activeElement?.id).toBe(banner().getAttribute('aria-labelledby'));
    click('[data-consent-reject]');
    expect(banner().hidden).toBe(true);
    expect(document.activeElement?.hasAttribute('data-consent-open')).toBe(true);
    expect(readConsent()).toMatchObject({ analytics: false, behaviour: false, surveys: false, adsOptOut: true });
    expect((window as unknown as Record<string, unknown>)[ga4DisableKey(GA)]).toBe(true);
    const gtagCalls = (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
    expect(gtagCalls.at(-1)).toEqual([
      'consent',
      'update',
      { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' },
    ]);
    expect(window.clarity?.q).toContainEqual(['consent', false]);
    expect(posthogStub()).toContainEqual(['opt_out_capturing']);
    expect(cfBeacon()).not.toBeNull();
  });

  it('re-enables after Accept again', () => {
    mount();
    click('[data-consent-accept]');
    click('[data-consent-open]');
    click('[data-consent-reject]');
    click('[data-consent-open]');
    click('[data-consent-accept]');
    expect((window as unknown as Record<string, unknown>)[ga4DisableKey(GA)]).toBe(false);
    expect(posthogStub()).toContainEqual(['opt_in_capturing']);
    expect(document.querySelectorAll(`#${GA4_SCRIPT_ID}`)).toHaveLength(1);
  });

  it('loads nothing after Reject and hides the banner', () => {
    mount();
    click('[data-consent-reject]');
    expect(banner().hidden).toBe(true);
    expect(byId(GA4_SCRIPT_ID)).toBeNull();
    expect(byId(CLARITY_SCRIPT_ID)).toBeNull();
    expect(byId(POSTHOG_SCRIPT_ID)).toBeNull();
    expect(cfBeacon()).not.toBeNull();
  });

  it('applies a stored choice without showing the banner', () => {
    writeConsent(createConsentChoice({ analytics: true }));
    mount();
    expect(banner().hidden).toBe(true);
    expect(byId(GA4_SCRIPT_ID)).not.toBeNull();
    expect(byId(CLARITY_SCRIPT_ID)).toBeNull();
    expect(byId(POSTHOG_SCRIPT_ID)).toBeNull();
  });

  it('treats Global Privacy Control as Reject', () => {
    setGpc(true);
    mount();
    expect(banner().hidden).toBe(true);
    expect(readConsent()).toMatchObject({ analytics: false, adsOptOut: true });
    expect(byId(GA4_SCRIPT_ID)).toBeNull();
  });

  it('follows a choice saved in another tab', () => {
    mount();
    act(() => {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(createConsentChoice({ behaviour: true })));
      window.dispatchEvent(new StorageEvent('storage', { key: CONSENT_STORAGE_KEY }));
    });
    expect(banner().hidden).toBe(true);
    expect(byId(CLARITY_SCRIPT_ID)).not.toBeNull();
  });
});

let probed: ConsentState | undefined;
function Probe(): null {
  probed = useConsent();
  return null;
}
const state = (): ConsentState => {
  if (!probed) throw new Error('Probe did not render');
  return probed;
};

describe('useConsent', () => {
  it('reports the choice and its actions update every user', () => {
    probed = undefined;
    act(() => {
      root = createRoot(container);
      root.render(<Probe />);
    });
    expect(state().ready).toBe(true);
    expect(state().choice).toBeNull();
    act(() => {
      state().save({ surveys: true });
    });
    expect(state().choice).toMatchObject({ surveys: true, analytics: false });
    act(() => {
      state().reject();
    });
    expect(state().choice).toMatchObject({ surveys: false, adsOptOut: true });
  });
});
