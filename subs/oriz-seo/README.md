# @chirag127/oriz-seo

SEO helpers for Next.js 16 App Router static export (`output: 'export'`): `Metadata` builder, JSON-LD builders and `<JsonLd />` server component, `sitemap.ts` and `robots.ts` builders, and `llms.txt` route helpers.

## Install

```bash
pnpm add @chirag127/oriz-seo
```

Peer dependencies: `next >= 16` and `react >= 19.3`. `next` is imported for types only, so this package adds no Next.js runtime bundle.

## Usage

### Root layout and page metadata

Define your site once and pass it to `buildMetadata`. Call it with only `site` in `app/layout.tsx` to set the default title, `%s | Site` template, icons and manifest. Call it with `site` and `page` on each page to set the canonical URL (trailing slash added by default), Open Graph and Twitter card.

```ts
// lib/seo.ts
import type { SiteConfig } from '@chirag127/oriz-seo';

export const site: SiteConfig = {
  name: 'Oriz Documents',
  url: 'https://oriz.in/documents/',
  tagline: 'Free browser-only PDF, invoice and resume tools.',
  locale: 'en_IN',
  defaultOgImage: 'og-default.png',
  twitterHandle: '@oriz_in',
};
```

```tsx
// app/layout.tsx
import { buildMetadata } from '@chirag127/oriz-seo';
import { site } from '../lib/seo';

export const metadata = buildMetadata({ site });
```

```tsx
// app/merge-pdf/page.tsx
import {
  breadcrumbListJsonLd,
  buildMetadata,
  faqPageJsonLd,
  howToJsonLd,
  JsonLd,
  webApplicationJsonLd,
} from '@chirag127/oriz-seo';
import { site } from '../../lib/seo';

export const metadata = buildMetadata({
  site,
  page: {
    title: 'Merge PDF',
    description: 'Combine PDF files locally in your browser.',
    path: 'merge-pdf',
  },
});

export default function MergePdfPage() {
  return (
    <>
      <JsonLd
        data={[
          breadcrumbListJsonLd(
            [
              { name: 'Home', url: '/' },
              { name: 'Documents', url: '/documents/' },
              { name: 'Merge PDF', url: '/documents/merge-pdf/' },
            ],
            site.url,
          ),
          webApplicationJsonLd({
            name: 'Merge PDF',
            description: 'Combine PDF files locally in your browser.',
            url: 'https://oriz.in/documents/merge-pdf/',
          }),
          howToJsonLd({
            name: 'How to merge PDF files',
            steps: [
              { name: 'Select files', text: 'Drop two or more PDF files.' },
              { name: 'Save', text: 'Click Merge and download the result.' },
            ],
          }),
          faqPageJsonLd([{ question: 'Are files uploaded?', answer: 'No. Everything runs in your browser.' }]),
        ]}
      />
      <main>...</main>
    </>
  );
}
```

Passing an array to `<JsonLd data={[...]} />` merges the nodes into one `@graph` document with `jsonLdGraph()` and escapes `<`, `>`, `&`, U+2028 and U+2029 so values cannot close the `<script>` tag.

### Sitemap (`app/sitemap.ts`)

Under `output: 'export'`, Next.js requires `export const dynamic = 'force-static'` in `app/sitemap.ts`.

```ts
import type { MetadataRoute } from 'next';
import { buildSitemap } from '@chirag127/oriz-seo';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemap(
    [
      { path: '', priority: 1 },
      { path: 'merge-pdf', lastModified: '2026-12-10', changeFrequency: 'weekly', priority: 0.8 },
    ],
    {
      baseUrl: 'https://oriz.in/documents/',
      exclude: ['/drafts/'],
    },
  );
}
```

`buildSitemap` uses `createSitemapFilter`, which excludes `/open-graph/`, `/offline/` and `/404/` by default and removes duplicates.

### Robots (`app/robots.ts`)

Under `output: 'export'`, Next.js requires `export const dynamic = 'force-static'` in `app/robots.ts`.

```ts
import type { MetadataRoute } from 'next';
import { buildRobots } from '@chirag127/oriz-seo';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return buildRobots({
    baseUrl: 'https://oriz.in',
    disallow: ['/offline/'],
  });
}
```

### `llms.txt` (`app/llms.txt/route.ts`)

Next.js reads route segment config directly from the route file, so keep `export const dynamic = 'force-static'` in `app/llms.txt/route.ts`.

```ts
import { createLlmsTxtHandler } from '@chirag127/oriz-seo';

export const dynamic = 'force-static';

export const GET = createLlmsTxtHandler({
  name: 'Oriz Documents',
  tagline: 'Free browser-only PDF, invoice and resume tools.',
  siteUrl: 'https://oriz.in/documents/',
  sections: [
    {
      heading: 'Tools',
      entries: [{ label: 'Merge PDF', href: 'merge-pdf/', summary: 'Combine PDFs locally.' }],
    },
  ],
});
```

## Limits

- `buildMetadata` expects an explicit `page.path` on every page; Next.js static export does not expose the active pathname inside `metadata`.
- Search engines read `robots.txt` only at the origin root (`https://oriz.in/robots.txt`), not under a subfolder.
- Use `faqPageJsonLd` only when the exact questions and answers appear in the visible page content.
