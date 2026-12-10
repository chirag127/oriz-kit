import { describe, expect, it } from 'vitest';
import {
  articleJsonLd,
  breadcrumbListJsonLd,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSeoMeta,
  createLlmsTxtResponse,
  createSitemapFilter,
  datasetJsonLd,
  formatPageTitle,
  normalizePathname,
  resolveCanonicalUrl,
  serializeJsonLd,
  softwareApplicationJsonLd,
} from '../src/index.js';

const site = { name: 'Oriz', url: 'https://oriz.in', tagline: 'Free tools.', locale: 'en_IN' };

describe('canonical URLs', () => {
  it('drops query and hash and keeps the path', () => {
    expect(resolveCanonicalUrl('https://oriz.in', '/pdf/merge/?a=1#top')).toBe('https://oriz.in/pdf/merge/');
  });

  it('adds a trailing slash for "always" but not for files', () => {
    expect(resolveCanonicalUrl('https://oriz.in', '/pdf/merge', 'always')).toBe('https://oriz.in/pdf/merge/');
    expect(normalizePathname('/llms.txt', 'always')).toBe('/llms.txt');
  });

  it('removes a trailing slash for "never" and keeps the root', () => {
    expect(normalizePathname('/pdf/merge/', 'never')).toBe('/pdf/merge');
    expect(normalizePathname('/', 'never')).toBe('/');
  });
});

describe('meta', () => {
  it('formats titles like oriz-in', () => {
    expect(formatPageTitle('Oriz', 'Oriz', 'Free tools.')).toBe('Oriz: Free tools.');
    expect(formatPageTitle('Merge PDF', 'Oriz')).toBe('Merge PDF | Oriz');
  });

  it('builds the full meta set with an Organization node first', () => {
    const meta = buildSeoMeta(site, { title: 'Merge PDF', description: 'Combine PDFs.', path: '/pdf/merge/' });
    expect(meta).toMatchObject({
      fullTitle: 'Merge PDF | Oriz',
      canonical: 'https://oriz.in/pdf/merge/',
      imageUrl: 'https://oriz.in/og-default.png',
      type: 'website',
      noindex: false,
      locale: 'en_IN',
    });
    expect(meta.jsonLd[0]).toMatchObject({ '@type': 'Organization', logo: 'https://oriz.in/pwa-512.png' });
  });

  it('can skip the Organization node and append page JSON-LD', () => {
    const extra = { '@type': 'Thing' };
    const meta = buildSeoMeta(site, { title: 'X', description: 'Y', includeOrganization: false, jsonLd: [extra] });
    expect(meta.jsonLd).toEqual([extra]);
  });

  it('escapes < in JSON-LD so a script tag cannot be closed', () => {
    expect(serializeJsonLd({ a: '</script><script>' })).not.toContain('<');
  });
});

describe('JSON-LD builders', () => {
  it('builds a BreadcrumbList with absolute URLs and 1-based positions', () => {
    const list = breadcrumbListJsonLd(
      [
        { name: 'Home', url: '/' },
        { name: 'PDF', url: '/pdf/' },
      ],
      'https://oriz.in',
    );
    expect(list.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://oriz.in/' },
      { '@type': 'ListItem', position: 2, name: 'PDF', item: 'https://oriz.in/pdf/' },
    ]);
  });

  it('builds Article, SoftwareApplication and Dataset nodes', () => {
    const article = articleJsonLd({
      headline: 'H',
      description: 'D',
      url: 'https://oriz.in/blog/h/',
      datePublished: '2026-12-10',
      authorName: 'Chirag Singhal',
    });
    expect(article).toMatchObject({ '@type': 'Article', dateModified: '2026-12-10' });
    expect(softwareApplicationJsonLd({ name: 'T', description: 'D', url: 'https://oriz.in/t/' })).toMatchObject({
      '@type': 'SoftwareApplication',
      offers: { price: '0' },
    });
    expect(
      datasetJsonLd({ name: 'N', description: 'D', url: 'https://oriz.in/data/n/', distributionUrl: '/n.json' }),
    ).toMatchObject({ '@type': 'Dataset', distribution: [{ contentUrl: '/n.json' }] });
  });
});

describe('sitemap and robots', () => {
  it('excludes the oriz-in defaults and extra patterns', () => {
    const filter = createSitemapFilter({ exclude: [/\/drafts\//] });
    expect(filter('https://oriz.in/pdf/merge/')).toBe(true);
    expect(filter('https://oriz.in/offline/')).toBe(false);
    expect(filter('https://oriz.in/open-graph/a.png')).toBe(false);
    expect(filter('https://oriz.in/drafts/x/')).toBe(false);
  });

  it('supports include lists and replacing defaults', () => {
    const filter = createSitemapFilter({ replaceDefaults: true, include: ['/pdf/'] });
    expect(filter('https://oriz.in/offline/pdf/')).toBe(true);
    expect(filter('https://oriz.in/blog/')).toBe(false);
  });

  it('writes robots.txt with an absolute sitemap URL', () => {
    expect(buildRobotsTxt({ siteUrl: 'https://oriz.in', disallow: ['/offline/'] })).toBe(
      'User-agent: *\nAllow: /\nDisallow: /offline/\n\nSitemap: https://oriz.in/sitemap-index.xml\n',
    );
  });
});

describe('llms.txt', () => {
  const doc = {
    name: 'Oriz',
    tagline: 'Free tools.',
    siteUrl: 'https://oriz.in',
    intro: ['Tools run in the browser.'],
    sections: [
      { heading: 'Tools', entries: [{ label: 'Merge PDF', href: '/pdf/merge/', summary: 'Combine PDFs.' }] },
      { heading: 'Empty', entries: [] },
    ],
    optional: [{ label: 'Privacy', href: '/legal/privacy/' }],
  };

  it('follows the llmstxt.org layout and skips empty sections', () => {
    expect(buildLlmsTxt(doc)).toBe(
      [
        '# Oriz',
        '',
        '> Free tools.',
        '',
        'Tools run in the browser.',
        '',
        '## Tools',
        '',
        '- [Merge PDF](https://oriz.in/pdf/merge/): Combine PDFs.',
        '',
        '## Optional',
        '',
        '- [Privacy](https://oriz.in/legal/privacy/)',
        '',
      ].join('\n'),
    );
  });

  it('returns a plain-text Response', async () => {
    const response = createLlmsTxtResponse(doc);
    expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toContain('# Oriz');
  });
});
