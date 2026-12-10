import { buildRobotsTxt } from '@chirag127/seo';
import type { APIRoute } from 'astro';
import { SITE } from '../site';

export const GET: APIRoute = ({ site }) =>
  new Response(buildRobotsTxt({ siteUrl: site ?? SITE.url, sitemapPath: '/demo/sitemap-index.xml' }), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
