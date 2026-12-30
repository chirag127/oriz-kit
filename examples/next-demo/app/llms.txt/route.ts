import { createLlmsTxtHandler } from '@chirag127/oriz-seo';
import { site } from '@/lib/site';

export const dynamic = 'force-static';

export const GET = createLlmsTxtHandler({
  name: site.name,
  tagline: site.tagline ?? '',
  siteUrl: site.url,
  intro: ['Demo of the @chirag127 oriz-kit packages.'],
  sections: [
    {
      heading: 'Pages',
      entries: [
        { label: 'Home', href: '', summary: 'All components.' },
        { label: 'Getting started', href: 'guide/', summary: 'How to use the packages.' },
      ],
    },
  ],
});
