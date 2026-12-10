# @chirag127/seo

Meta tags, canonical URLs, JSON-LD builders, `@astrojs/sitemap` filter helpers, `robots.txt` and `llms.txt` generators for Astro and static TypeScript sites.

## Install

```bash
pnpm add @chirag127/seo
```

## Usage

### Astro `<Seo />` component

```astro
---
import Seo from '@chirag127/seo/Seo.astro';
import { breadcrumbListJsonLd, softwareApplicationJsonLd } from '@chirag127/seo';

const site = {
  name: 'Oriz',
  url: 'https://oriz.in',
  tagline: 'Free browser tools and guides.',
  locale: 'en_IN',
};
---

<head>
  <Seo
    site={site}
    title="Merge PDF"
    description="Combine PDF files locally in your browser."
    jsonLd={[
      breadcrumbListJsonLd([
        { name: 'Home', url: '/' },
        { name: 'PDF', url: '/pdf/' },
        { name: 'Merge PDF', url: '/pdf/merge/' },
      ], site.url),
      softwareApplicationJsonLd({
        name: 'Merge PDF',
        description: 'Combine PDF files locally in your browser.',
        url: 'https://oriz.in/pdf/merge/',
      }),
    ]}
  />
</head>
```

### Sitemap filter (`astro.config.mjs`)

```ts
import sitemap from '@astrojs/sitemap';
import { createSitemapFilter } from '@chirag127/seo';

export default {
  integrations: [
    sitemap({
      filter: createSitemapFilter({ exclude: ['/drafts/'] }),
    }),
  ],
};
```

### `llms.txt` route (`src/pages/llms.txt.ts`)

```ts
import type { APIRoute } from 'astro';
import { createLlmsTxtResponse } from '@chirag127/seo';

export const GET: APIRoute = ({ site }) =>
  createLlmsTxtResponse({
    name: 'Oriz PDF',
    tagline: 'Free browser-only PDF tools.',
    siteUrl: site ?? 'https://oriz.in',
    sections: [
      {
        heading: 'Tools',
        entries: [{ label: 'Merge PDF', href: '/pdf/merge/', summary: 'Combine PDFs locally.' }],
      },
    ],
  });
```
