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
