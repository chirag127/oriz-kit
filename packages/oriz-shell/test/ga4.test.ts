// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildConsent,
  consentBannerNeeded,
  GA4_SCRIPT_ID,
  ga4Apply,
  ga4Configured,
  ga4ScriptUrl,
  ga4SetDefaults,
} from '../src/client.js';

const ID = 'G-TEST123456';
type W = Window & { dataLayer?: unknown[]; gtag?: unknown; [k: string]: unknown };
const w = window as unknown as W;
const calls = (): unknown[][] => (w.dataLayer ?? []).map((a) => Array.from(a as ArrayLike<unknown>));
const googleScripts = (): HTMLScriptElement[] =>
  Array.from(document.querySelectorAll('script')).filter((s) => s.src.includes('googletagmanager.com'));
const accepted = (): string => JSON.stringify(buildConsent(true));
const rejected = (): string => JSON.stringify(buildConsent(false));

beforeEach(() => {
  document.head.innerHTML = '';
  delete w.dataLayer;
  delete w.gtag;
  delete w.__orizGa4;
  delete w[`ga-disable-${ID}`];
});

describe('oriz-shell GA4 with Consent Mode v2 (FR-86)', () => {
  it('needs a G- measurement ID', () => {
    expect(ga4Configured(undefined)).toBe(false);
    expect(ga4Configured('')).toBe(false);
    expect(ga4Configured('UA-1234-1')).toBe(false);
    expect(ga4Configured(' G-9WTMQTBH5Q ')).toBe(true);
    expect(ga4ScriptUrl(ID)).toBe(`https://www.googletagmanager.com/gtag/js?id=${ID}`);
  });

  it('shows the banner when only GA4 waits for consent', () => {
    expect(consentBannerNeeded(undefined, undefined, undefined, ID)).toBe(true);
    expect(consentBannerNeeded(undefined, undefined, undefined, '')).toBe(false);
  });

  it('sets every consent signal to denied by default, once, without a request', () => {
    ga4SetDefaults(window);
    ga4SetDefaults(window);
    expect(calls()).toEqual([
      [
        'consent',
        'default',
        {
          ad_storage: 'denied',
          ad_user_data: 'denied',
          ad_personalization: 'denied',
          analytics_storage: 'denied',
          wait_for_update: 500,
        },
      ],
    ]);
    expect(googleScripts()).toHaveLength(0);
  });

  it('loads nothing from Google with no choice, a bad choice or a reject', () => {
    ga4SetDefaults(window);
    expect(ga4Apply(ID, null)).toBe(false);
    expect(ga4Apply(ID, '{bad')).toBe(false);
    expect(ga4Apply(ID, rejected())).toBe(false);
    expect(googleScripts()).toHaveLength(0);
    expect(calls().some((c) => c[0] === 'config')).toBe(false);
  });

  it('after accept grants analytics only, then loads gtag.js once and sends config', () => {
    ga4SetDefaults(window);
    expect(ga4Apply(ID, accepted())).toBe(true);
    expect(ga4Apply(ID, accepted())).toBe(true);
    const scripts = googleScripts();
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.id).toBe(GA4_SCRIPT_ID);
    expect(scripts[0]?.src).toBe(`https://www.googletagmanager.com/gtag/js?id=${ID}`);
    expect(scripts[0]?.async).toBe(true);
    const c = calls();
    expect(c[0]?.[1]).toBe('default');
    expect(c[1]).toEqual([
      'consent',
      'update',
      { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' },
    ]);
    expect(c[2]?.[0]).toBe('js');
    expect(c[3]).toEqual(['config', ID]);
    expect(c.filter((x) => x[0] === 'config')).toHaveLength(1);
  });

  it('a later reject denies analytics and stops GA4 hits', () => {
    ga4SetDefaults(window);
    ga4Apply(ID, accepted());
    expect(ga4Apply(ID, rejected())).toBe(false);
    expect(calls().at(-1)).toEqual([
      'consent',
      'update',
      { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' },
    ]);
    expect(w[`ga-disable-${ID}`]).toBe(true);
    ga4Apply(ID, accepted());
    expect(w[`ga-disable-${ID}`]).toBe(false);
    expect(googleScripts()).toHaveLength(1);
  });

  it('is wired into Analytics and the banner, with no Google tag in the static HTML', () => {
    const analytics = readFileSync(join(import.meta.dirname, '../src/astro/Analytics.astro'), 'utf8');
    expect(analytics).toContain('PUBLIC_GA_ID');
    expect(analytics).toContain('ga4SetDefaults');
    expect(analytics).toContain('ga4Apply');
    expect(analytics).toContain('CONSENT_EVENT');
    expect(analytics).not.toContain('googletagmanager');
    const banner = readFileSync(join(import.meta.dirname, '../src/astro/ConsentBanner.astro'), 'utf8');
    expect(banner).toContain('import.meta.env.PUBLIC_GA_ID');
  });
});
