// Demo site that builds every web-kit component. CI checks its output (scripts/check-demo.ts).
import sitemap from '@astrojs/sitemap';
import { createSitemapFilter } from '@chirag127/seo';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://oriz.in',
  base: '/demo',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [sitemap({ filter: createSitemapFilter() })],
});
