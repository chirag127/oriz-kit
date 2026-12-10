import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildMetadata,
  buildRobots,
  buildSitemap,
  JsonLd,
  organizationJsonLd,
  type SiteConfig,
  webSiteJsonLd,
} from '../src/index.js';

const site: SiteConfig = {
  name: 'Oriz',
  url: 'https://oriz.in',
  tagline: 'Free browser tools.',
  locale: 'en_IN',
  defaultOgImage: '/og-default.png',
  twitterHandle: 'oriz_in',
};

describe('buildMetadata', () => {
  it('builds root layout metadata with title template, icons and manifest', () => {
    const metadata = buildMetadata({ site });
    expect(String(metadata.metadataBase)).toBe('https://oriz.in/');
    expect(metadata.applicationName).toBe('Oriz');
    expect(metadata.title).toEqual({ default: 'Oriz: Free browser tools.', template: '%s | Oriz' });
    expect(metadata.description).toBe('Free browser tools.');
    expect(metadata.alternates).toEqual({ canonical: 'https://oriz.in/' });
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(metadata.icons).toEqual({
      icon: 'https://oriz.in/favicon.ico',
      apple: 'https://oriz.in/apple-touch-icon.png',
    });
    expect(metadata.manifest).toBe('https://oriz.in/manifest.webmanifest');
    expect(metadata.openGraph).toEqual({
      type: 'website',
      siteName: 'Oriz',
      locale: 'en_IN',
      title: 'Oriz: Free browser tools.',
      description: 'Free browser tools.',
      url: 'https://oriz.in/',
      images: [
        {
          url: 'https://oriz.in/og-default.png',
          width: 1200,
          height: 630,
          alt: 'Oriz: Free browser tools.',
        },
      ],
    });
    expect(metadata.twitter).toEqual({
      card: 'summary_large_image',
      site: '@oriz_in',
      creator: '@oriz_in',
      title: 'Oriz: Free browser tools.',
      description: 'Free browser tools.',
      images: [{ url: 'https://oriz.in/og-default.png', alt: 'Oriz: Free browser tools.' }],
    });
  });

  it('adds a trailing slash to page canonical URLs by default', () => {
    const metadata = buildMetadata({
      site,
      page: {
        title: 'Merge PDF',
        description: 'Combine PDFs locally.',
        path: '/pdf/merge',
        image: '/og/merge.png',
        imageAlt: 'Merge PDF preview',
        keywords: ['pdf', 'merge'],
      },
    });
    expect(metadata.title).toEqual({ absolute: 'Merge PDF | Oriz', template: '%s | Oriz' });
    expect(metadata.alternates).toEqual({ canonical: 'https://oriz.in/pdf/merge/' });
    expect(metadata.openGraph).toMatchObject({
      url: 'https://oriz.in/pdf/merge/',
      images: [{ url: 'https://oriz.in/og/merge.png', width: 1200, height: 630, alt: 'Merge PDF preview' }],
    });
    expect(metadata.keywords).toEqual(['pdf', 'merge']);
  });

  it('supports article metadata, noindex/nofollow, folder sites and opting out of icons/manifest', () => {
    const folderSite: SiteConfig = {
      name: 'Oriz PDF',
      url: 'https://oriz.in/pdf',
      icons: false,
      manifest: false,
    };
    const metadata = buildMetadata({
      site: folderSite,
      page: {
        title: 'Guide',
        description: 'How PDF compression works.',
        path: 'guide',
        type: 'article',
        noindex: true,
        nofollow: true,
        publishedTime: '2026-12-10',
        modifiedTime: '2026-12-11',
        authors: ['Chirag Singhal'],
      },
    });
    expect(metadata.alternates).toEqual({ canonical: 'https://oriz.in/pdf/guide/' });
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.icons).toBeUndefined();
    expect(metadata.manifest).toBeUndefined();
    expect(metadata.openGraph).toMatchObject({
      type: 'article',
      publishedTime: '2026-12-10',
      modifiedTime: '2026-12-11',
      authors: ['Chirag Singhal'],
    });
  });
});

describe('JsonLd component', () => {
  it('renders a single node and escapes <, >, & safely', () => {
    const html = renderToStaticMarkup(<JsonLd id="ld" data={{ '@type': 'Thing', name: '</script><img &>' }} />);
    expect(html).toContain('<script type="application/ld+json" id="ld">');
    expect(html).not.toContain('</script><img');
    expect(html).toContain('\\u003c/script\\u003e\\u003cimg \\u0026\\u003e');
  });

  it('combines an array of nodes into one @graph script', () => {
    const html = renderToStaticMarkup(
      <JsonLd
        data={[
          organizationJsonLd({ name: 'Oriz', url: 'https://oriz.in/' }),
          webSiteJsonLd({ name: 'Oriz', url: 'https://oriz.in/' }),
        ]}
      />,
    );
    expect(html.match(/<script type="application\/ld\+json">/g)).toHaveLength(1);
    const jsonText = html.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
    expect(JSON.parse(jsonText)).toEqual({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'Organization', name: 'Oriz', url: 'https://oriz.in/' },
        { '@type': 'WebSite', name: 'Oriz', url: 'https://oriz.in/' },
      ],
    });
  });
});

describe('buildSitemap', () => {
  it('adds trailing slashes, filters defaults and extra patterns, and deduplicates', () => {
    const sitemap = buildSitemap(
      [
        '/',
        {
          path: '/pdf/merge',
          lastModified: '2026-12-10',
          changeFrequency: 'weekly',
          priority: 0.8,
          images: ['/a.png'],
        },
        { path: '/pdf/merge/', priority: 0.2 },
        '/offline/',
        '/open-graph/card.png',
        '/404/',
        '/drafts/new',
      ],
      { baseUrl: 'https://oriz.in', exclude: ['/drafts/'] },
    );
    expect(sitemap).toEqual([
      { url: 'https://oriz.in/' },
      {
        url: 'https://oriz.in/pdf/merge/',
        lastModified: '2026-12-10',
        changeFrequency: 'weekly',
        priority: 0.8,
        images: ['https://oriz.in/a.png'],
      },
    ]);
  });

  it('keeps relative paths inside a folder baseUrl', () => {
    const sitemap = buildSitemap(['', 'merge'], { baseUrl: 'https://oriz.in/documents' });
    expect(sitemap).toEqual([{ url: 'https://oriz.in/documents/' }, { url: 'https://oriz.in/documents/merge/' }]);
  });
});

describe('buildRobots', () => {
  it('allows all crawlers and points to sitemap.xml by default', () => {
    expect(buildRobots({ baseUrl: 'https://oriz.in' })).toEqual({
      rules: { userAgent: '*', allow: ['/'] },
      sitemap: 'https://oriz.in/sitemap.xml',
    });
  });

  it('supports disallow, custom userAgent and multiple sitemaps', () => {
    expect(
      buildRobots({
        baseUrl: 'https://oriz.in/documents',
        userAgent: ['Googlebot', 'Bingbot'],
        disallow: ['/offline/', '/drafts/'],
        sitemapPath: ['sitemap.xml', '/sitemap.xml'],
      }),
    ).toEqual({
      rules: {
        userAgent: ['Googlebot', 'Bingbot'],
        allow: ['/'],
        disallow: ['/offline/', '/drafts/'],
      },
      sitemap: ['https://oriz.in/documents/sitemap.xml', 'https://oriz.in/sitemap.xml'],
    });
  });
});
