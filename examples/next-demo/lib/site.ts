import type { SiteConfig } from '@chirag127/seo';

export const site: SiteConfig = {
  name: 'Oriz kit demo',
  url: 'https://oriz.in/kit-demo/',
  tagline: 'Demo of the oriz-kit packages.',
  locale: 'en_IN',
};

// Fake IDs: the demo only proves that the markup and gates render. Nothing loads until a visitor accepts,
// and these IDs do not exist.
export const DEMO_IDS = {
  cloudflareToken: 'demo-beacon-token',
  ga4Id: 'G-DEMO000000',
  clarityId: 'demoClarity',
  adsenseClient: 'ca-pub-0000000000000000',
} as const;

export const PAGES = ['', 'guide'] as const;
