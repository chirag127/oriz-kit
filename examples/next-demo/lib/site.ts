import type { SiteConfig } from '@chirag127/seo';

export const site: SiteConfig = {
  name: 'Oriz kit demo',
  url: 'https://oriz.in/kit-demo/',
  tagline: 'Demo of the oriz-kit packages.',
  locale: 'en_IN',
};

// Fake IDs: the demo only proves that the markup renders. These IDs do not exist.
export const CF_BEACON_URL = 'https://static.cloudflareinsights.com/beacon.min.js';

export const DEMO_IDS = {
  cloudflareToken: 'demo-beacon-token',
  adsenseClient: 'ca-pub-0000000000000000',
} as const;

export const PAGES = ['', 'guide', 'shell'] as const;
