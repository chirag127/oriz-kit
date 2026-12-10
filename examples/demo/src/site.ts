import type { SeoSiteConfig } from '@chirag127/seo';

export const SITE: SeoSiteConfig = {
  name: 'Oriz',
  url: 'https://oriz.in',
  tagline: 'Free browser tools and guides.',
  locale: 'en_IN',
};

// Fake IDs: the demo only proves that the markup and gates render. Nothing is sent anywhere until a visitor
// accepts, and the IDs do not exist.
export const DEMO_IDS = {
  cfBeaconToken: 'demo-beacon-token',
  gaId: 'G-DEMO000000',
  clarityId: 'demoClarity',
} as const;
