import { buildRobots } from '@chirag127/oriz-seo';
import type { MetadataRoute } from 'next';
import { site } from '@/lib/site';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return buildRobots({ baseUrl: site.url });
}
