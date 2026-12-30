import { buildSitemap } from '@chirag127/oriz-seo';
import type { MetadataRoute } from 'next';
import { PAGES, site } from '@/lib/site';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemap([...PAGES], { baseUrl: site.url });
}
