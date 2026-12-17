import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buttonVariants, cn, LEGAL_LINKS } from '../src/index.js';

describe('oriz-shell', () => {
  it('merges classes like oriz-pdf cn()', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
  });
  it('keeps the shadcn button variants', () => {
    expect(buttonVariants({ variant: 'ghost', size: 'sm' })).toContain('hover:bg-muted');
  });
  it('links to root /legal/ pages', () => {
    expect(LEGAL_LINKS.every((l) => l.href.startsWith('/legal/'))).toBe(true);
  });
  it('Footer uses LEGAL_LINKS', () => {
    const footer = readFileSync(new URL('../src/astro/Footer.astro', import.meta.url), 'utf8');
    expect(footer).toContain('LEGAL_LINKS');
  });
});

import { filterPalette, resolveDark } from '../src/client.js';

describe('oriz-shell owner rules', () => {
  const header = readFileSync(new URL('../src/astro/Header.astro', import.meta.url), 'utf8');
  it('header is not sticky on desktop', () => {
    expect(header).toContain('lg:static');
    expect(header).not.toContain('lg:sticky');
  });
  it('has a Ctrl+K palette and a Tools menu', () => {
    expect(header).toContain('data-oriz-palette-open');
    expect(header).toContain('OrizCommandPalette');
    expect(header).toContain('Tools');
  });
  it('resolves system theme', () => {
    expect(resolveDark('system', true)).toBe(true);
    expect(resolveDark('light', true)).toBe(false);
    expect(resolveDark('dark', false)).toBe(true);
  });
  it('filters palette by every word', () => {
    expect(filterPalette(['merge pdf', 'split pdf', 'emi'], 'pdf me')).toEqual([0]);
    expect(filterPalette(['a', 'b'], '')).toEqual([0, 1]);
  });
  it('footer has 4 link columns', () => {
    const footer = readFileSync(new URL('../src/astro/Footer.astro', import.meta.url), 'utf8');
    expect(footer).toContain('lg:grid-cols-4');
    expect(footer).toContain("title: 'Legal'");
  });
});

describe('ToolPage layout', () => {
  const page = readFileSync(new URL('../src/astro/ToolPage.astro', import.meta.url), 'utf8');
  it('emits FAQPage JSON-LD', () => {
    expect(page).toContain("'@type': 'FAQPage'");
  });
  it('has input, output, privacy and ad slots', () => {
    for (const s of ['name="input"', 'name="output"', 'data-oriz-privacy', 'name="ad-top"', 'name="ad-bottom"']) {
      expect(page).toContain(s);
    }
  });
  it('keeps ad slots outside the tool section', () => {
    const tool = page.slice(
      page.indexOf('data-oriz-tool '),
      page.indexOf('</section>', page.indexOf('data-oriz-tool ')),
    );
    expect(tool).not.toContain('data-oriz-ad');
  });
  it('is exported', () => {
    const pkg = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
    expect(pkg).toContain('./ToolPage.astro');
  });
});

import { ORIZ_CATEGORIES } from '../src/index.js';

describe('oriz-shell GuideLayout', () => {
  const layout = readFileSync(new URL('../src/astro/GuideLayout.astro', import.meta.url), 'utf8');
  it('lists exactly 18 categories', () => {
    expect(ORIZ_CATEGORIES).toHaveLength(18);
    expect(new Set(ORIZ_CATEGORIES.map((c) => c.href)).size).toBe(18);
  });
  it('has a summary box, real checkboxes, sources, related and a categories footer', () => {
    expect(layout).toContain('data-guide-summary');
    expect(layout).toContain('type="checkbox"');
    expect(layout).toContain('data-guide-sources');
    expect(layout).toContain('data-guide-related');
    expect(layout).toContain('ORIZ_CATEGORIES');
  });
  it('is two columns on large screens', () => {
    expect(layout).toContain('lg:grid-cols-[minmax(0,1fr)_17rem]');
  });
  it('exports the layout and callout', () => {
    const pkg = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
    expect(pkg).toContain('./GuideLayout.astro');
    expect(pkg).toContain('./GuideCallout.astro');
  });
});

describe('oriz-shell share and social meta', () => {
  const base = readFileSync(new URL('../src/astro/BaseLayout.astro', import.meta.url), 'utf8');
  const share = readFileSync(new URL('../src/astro/ShareButtons.astro', import.meta.url), 'utf8');
  it('BaseLayout always emits Open Graph and Twitter tags', () => {
    for (const s of ['og:title', 'og:description', 'og:url', 'og:image', 'twitter:card']) {
      expect(base).toContain(s);
    }
    expect(base).toContain("'https://oriz.in/pwa-512.png'");
  });
  it('ShareButtons has copy, X, WhatsApp and LinkedIn with no third-party script', () => {
    for (const s of ['data-oriz-share-copy', 'x.com/intent', 'wa.me', 'linkedin.com/sharing']) {
      expect(share).toContain(s);
    }
    expect(share).not.toMatch(/<script[^>]+src=/);
  });
  it('ShareButtons is exported', () => {
    const pkg = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
    expect(pkg).toContain('./ShareButtons.astro');
  });
});

import { AD_FORBIDDEN_AREA, adsConfigured, adsConsentAllows, adsScriptUrl } from '../src/client.js';

describe('oriz-shell ads (FR-87)', () => {
  const ok = JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), adsOptOut: false });
  it('is off unless the flag and a client ID are set', () => {
    expect(adsConfigured(undefined, 'ca-pub-123')).toBe(false);
    expect(adsConfigured('false', 'ca-pub-123')).toBe(false);
    expect(adsConfigured('true', '')).toBe(false);
    expect(adsConfigured('true', undefined)).toBe(false);
    expect(adsConfigured('true', 'bad')).toBe(false);
    expect(adsConfigured('true', 'ca-pub-123')).toBe(true);
  });
  it('needs a fresh consent choice without an ads opt-out', () => {
    expect(adsConsentAllows(null)).toBe(false);
    expect(adsConsentAllows('not json')).toBe(false);
    expect(adsConsentAllows(ok)).toBe(true);
    expect(adsConsentAllows(JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), adsOptOut: true }))).toBe(
      false,
    );
    expect(
      adsConsentAllows(JSON.stringify({ version: 2, updatedAt: new Date().toISOString(), adsOptOut: false })),
    ).toBe(false);
    expect(adsConsentAllows(ok, Date.now() + 200 * 24 * 3600 * 1000)).toBe(false);
  });
  it('blocks tool areas and builds the AdSense URL', () => {
    expect(AD_FORBIDDEN_AREA).toContain('[data-oriz-tool]');
    expect(adsScriptUrl('ca-pub-1')).toBe(
      'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1',
    );
  });
  it('AdSlot renders only through the flags and ToolLayout marks the tool area', () => {
    const slot = readFileSync(new URL('../src/astro/AdSlot.astro', import.meta.url), 'utf8');
    expect(slot).toContain('PUBLIC_ADS_ENABLED');
    expect(slot).toContain('PUBLIC_ADSENSE_CLIENT');
    expect(slot).toContain('adsConsentAllows');
    const tool = readFileSync(new URL('../src/astro/ToolLayout.astro', import.meta.url), 'utf8');
    expect(tool).toContain('data-oriz-tool');
  });
});

import {
  analyticsConsentAllows,
  buildConsent,
  cfBeaconConfigured,
  consentBannerNeeded,
  posthogConfigured,
  posthogScriptUrl,
  readConsent,
} from '../src/client.js';

describe('oriz-shell analytics and consent (FR-85, FR-86)', () => {
  it('loads the Cloudflare beacon only with a token', () => {
    expect(cfBeaconConfigured(undefined)).toBe(false);
    expect(cfBeaconConfigured('')).toBe(false);
    expect(cfBeaconConfigured('abc')).toBe(false);
    expect(cfBeaconConfigured('0123456789abcdef')).toBe(true);
  });
  it('loads PostHog only with a phc_ key', () => {
    expect(posthogConfigured(undefined)).toBe(false);
    expect(posthogConfigured('')).toBe(false);
    expect(posthogConfigured('nope')).toBe(false);
    expect(posthogConfigured('phc_abc123')).toBe(true);
  });
  it('shows the banner only when something waits for consent', () => {
    expect(consentBannerNeeded(undefined, undefined, undefined)).toBe(false);
    expect(consentBannerNeeded('phc_abc', undefined, undefined)).toBe(true);
    expect(consentBannerNeeded(undefined, 'true', 'ca-pub-1')).toBe(true);
  });
  it('accept and reject round trip through the stored shape', () => {
    const yes = JSON.stringify(buildConsent(true));
    const no = JSON.stringify(buildConsent(false));
    expect(analyticsConsentAllows(yes)).toBe(true);
    expect(adsConsentAllows(yes)).toBe(true);
    expect(analyticsConsentAllows(no)).toBe(false);
    expect(adsConsentAllows(no)).toBe(false);
    expect(readConsent(no)?.analytics).toBe(false);
  });
  it('treats no, bad or stale choices as no consent', () => {
    expect(analyticsConsentAllows(null)).toBe(false);
    expect(analyticsConsentAllows('{bad')).toBe(false);
    expect(readConsent(JSON.stringify(buildConsent(true)), Date.now() + 200 * 24 * 3600 * 1000)).toBeNull();
  });
  it('builds the PostHog asset URL', () => {
    expect(posthogScriptUrl('https://us.i.posthog.com')).toBe('https://us-assets.i.posthog.com/static/array.js');
    expect(posthogScriptUrl('https://eu.i.posthog.com/')).toBe('https://eu-assets.i.posthog.com/static/array.js');
    expect(posthogScriptUrl('https://ph.example.com')).toBe('https://ph.example.com/static/array.js');
  });
  it('components are wired into BaseLayout and exported', () => {
    const base = readFileSync(new URL('../src/astro/BaseLayout.astro', import.meta.url), 'utf8');
    expect(base).toContain('<ConsentBanner />');
    expect(base).toContain('<Analytics />');
    const analytics = readFileSync(new URL('../src/astro/Analytics.astro', import.meta.url), 'utf8');
    expect(analytics).toContain('PUBLIC_CF_BEACON');
    expect(analytics).toContain('PUBLIC_POSTHOG_KEY');
    expect(analytics).toContain('analyticsConsentAllows');
    const pkg = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
    expect(pkg).toContain('./ConsentBanner.astro');
    expect(pkg).toContain('./Analytics.astro');
  });
});

describe('BaseLayout canonical', () => {
  const layout = readFileSync(new URL('../src/astro/BaseLayout.astro', import.meta.url), 'utf8');
  it('builds canonical and og:url from the site base path', () => {
    expect(layout).toContain('import.meta.env.BASE_URL');
    expect(layout).toContain('ORIZ_PATH_PREFIX');
    expect(layout).toContain('const canonical = new URL(fullPath, site).href');
    expect(layout).toContain('<meta property="og:url" content={canonical} />');
  });
});
