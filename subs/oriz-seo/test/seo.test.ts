import { describe, expect, it } from 'vitest';
import {
  articleJsonLd,
  breadcrumbListJsonLd,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSeoMeta,
  createLlmsTxtHandler,
  createLlmsTxtResponse,
  createSitemapFilter,
  datasetJsonLd,
  faqPageJsonLd,
  formatPageTitle,
  howToJsonLd,
  jsonLdGraph,
  normalizePathname,
  normalizeTwitterHandle,
  organizationJsonLd,
  profilePageJsonLd,
  resolveCanonicalUrl,
  serializeJsonLd,
  softwareApplicationJsonLd,
  webApplicationJsonLd,
  webSiteJsonLd,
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

  it('resolves relative paths inside a folder site URL', () => {
    expect(resolveCanonicalUrl('https://oriz.in/pdf', 'merge', 'always')).toBe('https://oriz.in/pdf/merge/');
  });
});

describe('meta helpers', () => {
  it('formats titles and twitter handles', () => {
    expect(formatPageTitle('Oriz', 'Oriz', 'Free tools.')).toBe('Oriz: Free tools.');
    expect(formatPageTitle('Merge PDF', 'Oriz')).toBe('Merge PDF | Oriz');
    expect(normalizeTwitterHandle('oriz_in')).toBe('@oriz_in');
    expect(normalizeTwitterHandle('@oriz_in')).toBe('@oriz_in');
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

  it('escapes <, >, & and line separators in JSON-LD while staying valid JSON', () => {
    const raw = { a: '</script><script>&\u2028\u2029' };
    const serialized = serializeJsonLd(raw);
    expect(serialized).not.toMatch(/[<>&\u2028\u2029]/);
    expect(serialized).toContain('\\u003c/script\\u003e');
    expect(JSON.parse(serialized)).toEqual(raw);
  });
});

describe('JSON-LD builders', () => {
  it('builds Organization and WebSite with optional SearchAction', () => {
    const org = organizationJsonLd({
      name: 'Oriz',
      url: 'https://oriz.in/',
      logo: 'https://oriz.in/pwa-512.png',
      sameAs: ['https://github.com/chirag127'],
    });
    expect(org).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Oriz',
      url: 'https://oriz.in/',
      logo: 'https://oriz.in/pwa-512.png',
      sameAs: ['https://github.com/chirag127'],
    });

    const plainSite = webSiteJsonLd({ name: 'Oriz', url: 'https://oriz.in/', inLanguage: 'en' });
    expect(plainSite).toEqual({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Oriz',
      url: 'https://oriz.in/',
      inLanguage: 'en',
    });

    const searchableSite = webSiteJsonLd({
      name: 'Oriz',
      url: 'https://oriz.in/',
      searchUrlTemplate: 'https://oriz.in/search/?q={search_term_string}',
    });
    expect(searchableSite.potentialAction).toEqual({
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: 'https://oriz.in/search/?q={search_term_string}',
      },
      'query-input': 'required name=search_term_string',
    });

    expect(() =>
      webSiteJsonLd({ name: 'Oriz', url: 'https://oriz.in/', searchUrlTemplate: 'https://oriz.in/search/' }),
    ).toThrow('{search_term_string}');
  });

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

  it('builds SoftwareApplication and WebApplication with a free offer', () => {
    expect(
      softwareApplicationJsonLd({
        name: 'Merge PDF',
        description: 'Combine PDFs.',
        url: 'https://oriz.in/pdf/merge/',
        applicationCategory: 'BusinessApplication',
      }),
    ).toEqual({
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Merge PDF',
      description: 'Combine PDFs.',
      url: 'https://oriz.in/pdf/merge/',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Any',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    });

    expect(
      webApplicationJsonLd({
        name: 'Merge PDF',
        description: 'Combine PDFs.',
        url: 'https://oriz.in/pdf/merge/',
      }),
    ).toMatchObject({
      '@type': 'WebApplication',
      applicationCategory: 'UtilitiesApplication',
      browserRequirements: 'Requires JavaScript.',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    });
  });

  it('builds FAQPage and rejects empty lists', () => {
    const faq = faqPageJsonLd([
      { question: 'Are files uploaded?', answer: 'No. Everything runs in your browser.' },
      { question: 'Is it free?', answer: 'Yes, with no limits.' },
    ]);
    expect(faq).toEqual({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'Are files uploaded?',
          acceptedAnswer: { '@type': 'Answer', text: 'No. Everything runs in your browser.' },
        },
        {
          '@type': 'Question',
          name: 'Is it free?',
          acceptedAnswer: { '@type': 'Answer', text: 'Yes, with no limits.' },
        },
      ],
    });
    expect(() => faqPageJsonLd([])).toThrow('at least one question');
  });

  it('builds HowTo with numbered steps, tools and supplies, and rejects empty steps', () => {
    const howTo = howToJsonLd({
      name: 'How to merge PDFs',
      description: 'Combine two PDFs in the browser.',
      totalTime: 'PT1M',
      tools: ['Modern browser'],
      supplies: ['Two PDF files'],
      steps: [
        { name: 'Pick files', text: 'Select the PDFs you want to combine.' },
        { name: 'Download', text: 'Click Merge and save the output.', url: 'https://oriz.in/pdf/merge/#download' },
      ],
    });
    expect(howTo).toEqual({
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: 'How to merge PDFs',
      description: 'Combine two PDFs in the browser.',
      totalTime: 'PT1M',
      tool: [{ '@type': 'HowToTool', name: 'Modern browser' }],
      supply: [{ '@type': 'HowToSupply', name: 'Two PDF files' }],
      step: [
        { '@type': 'HowToStep', position: 1, name: 'Pick files', text: 'Select the PDFs you want to combine.' },
        {
          '@type': 'HowToStep',
          position: 2,
          name: 'Download',
          text: 'Click Merge and save the output.',
          url: 'https://oriz.in/pdf/merge/#download',
        },
      ],
    });
    expect(() => howToJsonLd({ name: 'Empty', steps: [] })).toThrow('at least one step');
  });

  it('combines nodes with jsonLdGraph and strips per-node @context', () => {
    const graph = jsonLdGraph([
      organizationJsonLd({ name: 'Oriz', url: 'https://oriz.in/' }),
      webSiteJsonLd({ name: 'Oriz', url: 'https://oriz.in/' }),
    ]);
    expect(graph).toEqual({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'Organization', name: 'Oriz', url: 'https://oriz.in/' },
        { '@type': 'WebSite', name: 'Oriz', url: 'https://oriz.in/' },
      ],
    });
  });

  it('builds Article, Dataset and ProfilePage nodes', () => {
    const article = articleJsonLd({
      headline: 'H',
      description: 'D',
      url: 'https://oriz.in/blog/h/',
      datePublished: '2026-12-10',
      authorName: 'Chirag Singhal',
    });
    expect(article).toMatchObject({ '@type': 'Article', dateModified: '2026-12-10' });
    expect(
      datasetJsonLd({ name: 'N', description: 'D', url: 'https://oriz.in/data/n/', distributionUrl: '/n.json' }),
    ).toMatchObject({ '@type': 'Dataset', distribution: [{ contentUrl: '/n.json' }] });
    expect(
      profilePageJsonLd({ name: 'Chirag', url: 'https://chirag127.com/', sameAs: ['https://github.com/chirag127'] }),
    ).toMatchObject({ '@type': 'ProfilePage', mainEntity: { '@type': 'Person', name: 'Chirag' } });
  });
});

describe('sitemap filter and plain robots.txt', () => {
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

  it('writes robots.txt with an absolute sitemap.xml URL', () => {
    expect(buildRobotsTxt({ siteUrl: 'https://oriz.in', disallow: ['/offline/'] })).toBe(
      'User-agent: *\nAllow: /\nDisallow: /offline/\n\nSitemap: https://oriz.in/sitemap.xml\n',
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

  it('returns a plain-text Response and a force-static route GET handler', async () => {
    const response = createLlmsTxtResponse(doc);
    expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toContain('# Oriz');

    const GET = createLlmsTxtHandler(doc);
    const handled = GET();
    expect(handled.status).toBe(200);
    expect(handled.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(await handled.text()).toBe(buildLlmsTxt(doc));
  });
});
