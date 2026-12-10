import { createLlmsTxtResponse } from '@chirag127/seo';
import type { APIRoute } from 'astro';
import { SITE } from '../site';

export const GET: APIRoute = ({ site }) =>
  createLlmsTxtResponse({
    name: SITE.name,
    tagline: SITE.tagline ?? '',
    siteUrl: site ?? SITE.url,
    intro: ['Demo of the @chirag127 web-kit packages.'],
    sections: [{ heading: 'Pages', entries: [{ label: 'Demo', href: '/demo/', summary: 'All components.' }] }],
  });
