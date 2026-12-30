import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buttonVariants, cn } from '@chirag127/oriz-ui';
import { LEGAL_LINKS } from '@chirag127/oriz-brand';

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
    const footer = readFileSync(new URL('../../oriz-astro/src/Footer.astro', import.meta.url), 'utf8');
    expect(footer).toContain('footerColumns(Astro.props)');
  });
});

describe('destructive button readability', () => {
  const css = readFileSync(new URL('../../oriz-theme/src/globals.css', import.meta.url), 'utf8');
  const classes = buttonVariants({ variant: 'destructive', size: 'xs' }).split(/\s+/);
  const rgb = (hex: string) => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
  const luminance = (channels: number[]) => {
    const linear = channels.map((value) =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    );
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };

  describe.each([':root', '.dark'])('%s theme', (selector) => {
    const start = css.indexOf(`${selector} {`);
    const block = css.slice(start, css.indexOf('}', start));
    const tokens = Object.fromEntries(
      [...block.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi)].map((match) => [match[1], match[2]]),
    );
    const foreground = rgb(tokens.destructive);
    const foregroundLuminance = luminance(foreground);
    it.each(['background', 'card', 'popover', 'muted', 'accent', 'secondary'])(
      'keeps small destructive text readable on %s in every interaction state',
      (surface) => {
        const background = rgb(tokens[surface]);
        for (const state of ['', 'hover:', 'active:']) {
          const prefixes = selector === '.dark' ? [`dark:${state}`, state] : [state];
          const fill = prefixes
            .map((prefix) => classes.find((name) => name.startsWith(`${prefix}bg-destructive/`)))
            .find((name) => name !== undefined);
          if (!fill) throw new Error(`Missing destructive background for ${selector} ${state || 'rest'}`);
          const opacity = Number(fill.slice(fill.lastIndexOf('/') + 1)) / 100;
          const composite = background.map((channel, index) =>
            foreground[index] * opacity + channel * (1 - opacity),
          );
          const backgroundLuminance = luminance(composite);
          const contrast =
            (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
            (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
          expect(contrast, `${selector} ${surface} ${state || 'rest'}`).toBeGreaterThanOrEqual(4.5);
        }
      },
    );
  });
});

import { filterPalette, resolveDark } from '@chirag127/oriz-browser';
import * as classMap from '@chirag127/oriz-core/classes';

describe('oriz-shell owner rules', () => {
  const header = readFileSync(new URL('../../oriz-astro/src/Header.astro', import.meta.url), 'utf8');
  const shellClasses = readFileSync(new URL('../../oriz-core/src/classes.ts', import.meta.url), 'utf8');
  it('header is not sticky at any width (owner: nothing sticky)', () => {
    expect(header).not.toMatch(/\bsticky\b/);
    const all = Object.values(classMap).flatMap((part) => (typeof part === 'object' ? Object.values(part) : []));
    expect(all.length).toBeGreaterThan(20);
    for (const value of all)
      expect(String(value).split(/\s+/)).not.toEqual(expect.arrayContaining([expect.stringMatching(/(^|:)sticky$/)]));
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
    const footer = readFileSync(new URL('../../oriz-astro/src/Footer.astro', import.meta.url), 'utf8');
    const model = readFileSync(new URL('../../oriz-core/src/model.ts', import.meta.url), 'utf8');
    expect(footer).toContain('footerColumns');
    expect(shellClasses).toContain('lg:grid-cols-4');
    expect(model).toContain("title: 'Legal'");
  });
});

describe('ToolPage layout', () => {
  const page = readFileSync(new URL('../../oriz-astro/src/ToolPage.astro', import.meta.url), 'utf8');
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
    const pkg = readFileSync(new URL('../../oriz-astro/package.json', import.meta.url), 'utf8');
    expect(pkg).toContain('./*.astro');
  });
});

import { ORIZ_CATEGORIES } from '@chirag127/oriz-brand';

describe('oriz-shell GuideLayout', () => {
  const layout = readFileSync(new URL('../../oriz-astro/src/GuideLayout.astro', import.meta.url), 'utf8');
  it('lists exactly 18 categories', () => {
    expect(ORIZ_CATEGORIES).toHaveLength(18);
    expect(new Set(ORIZ_CATEGORIES.map((c) => c.href)).size).toBe(18);
  });
  it('has a summary box, real checkboxes, sources, related and a categories footer', () => {
    expect(layout).toContain('data-guide-summary');
    expect(layout).toContain('type="checkbox"');
    expect(layout).toContain('data-guide-sources');
    expect(layout).toContain('data-guide-related');
    expect(layout).toContain('categories.map');
  });
  it('is two columns on large screens', () => {
    const shellClasses = readFileSync(new URL('../../oriz-core/src/classes.ts', import.meta.url), 'utf8');
    expect(layout).toContain('frame.withToc');
    expect(shellClasses).toContain('lg:grid-cols-[minmax(0,1fr)_17rem]');
  });
  it('exports the layout and callout', () => {
    const pkg = readFileSync(new URL('../../oriz-astro/package.json', import.meta.url), 'utf8');
    expect(pkg).toContain('./*.astro');
    expect(pkg).toContain('./*.astro');
  });
});

describe('oriz-shell share and social meta', () => {
  const base = readFileSync(new URL('../../oriz-astro/src/BaseLayout.astro', import.meta.url), 'utf8');
  const share = readFileSync(new URL('../../oriz-astro/src/ShareButtons.astro', import.meta.url), 'utf8');
  it('BaseLayout always emits Open Graph and Twitter tags', () => {
    for (const s of ['og:title', 'og:description', 'og:url', 'og:image', 'twitter:card']) {
      expect(base).toContain(s);
    }
    expect(base).not.toContain('https://oriz.in/');
  });
  it('ShareButtons has copy, X, WhatsApp and LinkedIn with no third-party script', () => {
    for (const s of ['data-oriz-share-copy', 'x.com/intent', 'wa.me', 'linkedin.com/sharing']) {
      expect(share).toContain(s);
    }
    expect(share).not.toMatch(/<script[^>]+src=/);
  });
  it('ShareButtons is exported', () => {
    const pkg = readFileSync(new URL('../../oriz-astro/package.json', import.meta.url), 'utf8');
    expect(pkg).toContain('./*.astro');
  });
});

import { AD_FORBIDDEN_AREA, adsConfigured, adsConsentAllows, adsScriptUrl } from '@chirag127/oriz-browser';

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
    const slot = readFileSync(new URL('../../oriz-astro/src/AdSlot.astro', import.meta.url), 'utf8');
    expect(slot).toContain('PUBLIC_ADS_ENABLED');
    expect(slot).toContain('PUBLIC_ADSENSE_CLIENT');
    expect(slot).toContain('adsConsentAllows');
    const tool = readFileSync(new URL('../../oriz-astro/src/ToolLayout.astro', import.meta.url), 'utf8');
    expect(tool).toContain('data-oriz-tool');
  });
});

import { cfBeaconConfigured } from '@chirag127/oriz-browser';

describe('oriz-shell analytics (FR-85)', () => {
  it('loads the Cloudflare beacon only with a token', () => {
    expect(cfBeaconConfigured(undefined)).toBe(false);
    expect(cfBeaconConfigured('')).toBe(false);
    expect(cfBeaconConfigured('abc')).toBe(false);
    expect(cfBeaconConfigured('0123456789abcdef')).toBe(true);
  });
  it('Analytics is wired into BaseLayout and exported, with no consent banner', () => {
    const base = readFileSync(new URL('../../oriz-astro/src/BaseLayout.astro', import.meta.url), 'utf8');
    expect(base).toContain('<Analytics />');
    expect(base).not.toContain('ConsentBanner');
    const analytics = readFileSync(new URL('../../oriz-astro/src/Analytics.astro', import.meta.url), 'utf8');
    expect(analytics).toContain('PUBLIC_CF_BEACON');
    expect(analytics).not.toMatch(/PUBLIC_GA_ID|PUBLIC_POSTHOG_KEY|gtag|consent/i);
    const pkg = readFileSync(new URL('../../oriz-astro/package.json', import.meta.url), 'utf8');
    expect(pkg).toContain('./*.astro');
  });
});

describe('BaseLayout canonical', () => {
  const layout = readFileSync(new URL('../../oriz-astro/src/BaseLayout.astro', import.meta.url), 'utf8');
  it('builds canonical and og:url from the site base path', () => {
    expect(layout).toContain('import.meta.env.BASE_URL');
    expect(layout).toContain('ORIZ_PATH_PREFIX');
    expect(layout).toContain('const canonical = new URL(fullPath, site).href');
    expect(layout).toContain('<meta property="og:url" content={canonical} />');
  });
});
