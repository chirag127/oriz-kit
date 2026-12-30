import type { SiteConfig } from '@chirag127/oriz-seo';

export const site: SiteConfig = {
  name: 'Oriz kit demo',
  url: 'https://oriz.in/kit-demo/',
  tagline: 'Demo of the oriz-kit packages.',
  locale: 'en_IN',
};

export const PAGES = ['', 'guide', 'shell'] as const;
