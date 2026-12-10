import type { MetadataRoute } from 'next';
import { resolveCanonicalUrl, type TrailingSlash, toSiteBase } from './meta.js';

export type UrlPattern = string | RegExp;

export const DEFAULT_SITEMAP_EXCLUDE: readonly string[] = ['/open-graph/', '/offline/', '/404/'] as const;

export interface SitemapFilterOptions {
  /** Extra substrings or regexes to exclude from the sitemap. */
  readonly exclude?: readonly UrlPattern[];
  /** Replace the default exclusion list instead of extending it. */
  readonly replaceDefaults?: boolean;
  /** When non-empty, only pages matching at least one pattern are kept. */
  readonly include?: readonly UrlPattern[];
}

function matchesPattern(page: string, pattern: UrlPattern): boolean {
  return typeof pattern === 'string' ? page.includes(pattern) : pattern.test(page);
}

/**
 * Builds a `filter(page)` callback. `buildSitemap` uses it; it also works on any list of URLs.
 * Defaults match oriz-in: exclude `/open-graph/`, `/offline/` and `/404/`.
 */
export function createSitemapFilter(options: SitemapFilterOptions = {}): (page: string) => boolean {
  const excludes: readonly UrlPattern[] = options.replaceDefaults
    ? (options.exclude ?? [])
    : [...DEFAULT_SITEMAP_EXCLUDE, ...(options.exclude ?? [])];
  const includes = options.include;

  return (page: string): boolean => {
    if (excludes.some((pattern) => matchesPattern(page, pattern))) {
      return false;
    }
    if (includes && includes.length > 0) {
      return includes.some((pattern) => matchesPattern(page, pattern));
    }
    return true;
  };
}

export type ChangeFrequency = 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';

export interface SitemapPage {
  /** Site path (`/pdf/merge/`), path inside the site URL (`merge/`) or absolute URL. */
  readonly path: string;
  readonly lastModified?: string | Date;
  readonly changeFrequency?: ChangeFrequency;
  readonly priority?: number;
  /** Image paths or URLs, resolved against the site URL. */
  readonly images?: readonly string[];
}

export interface BuildSitemapOptions extends SitemapFilterOptions {
  readonly baseUrl: string | URL;
  /** Defaults to `always`, which matches `trailingSlash: true` in `next.config`. */
  readonly trailingSlash?: TrailingSlash;
}

/**
 * Builds the return value of `app/sitemap.ts`. URLs become absolute and canonical, pass the
 * `createSitemapFilter` rules and are de-duplicated (first entry wins).
 * With `output: 'export'`, the route file needs `export const dynamic = 'force-static'`.
 */
export function buildSitemap(
  pages: readonly (string | SitemapPage)[],
  options: BuildSitemapOptions,
): MetadataRoute.Sitemap {
  const base = toSiteBase(options.baseUrl);
  const keep = createSitemapFilter(options);
  const seen = new Set<string>();
  const sitemap: MetadataRoute.Sitemap = [];
  for (const input of pages) {
    const page: SitemapPage = typeof input === 'string' ? { path: input } : input;
    const url = resolveCanonicalUrl(base, page.path, options.trailingSlash ?? 'always');
    if (seen.has(url) || !keep(url)) {
      continue;
    }
    seen.add(url);
    const entry: MetadataRoute.Sitemap[number] = { url };
    if (page.lastModified !== undefined) entry.lastModified = page.lastModified;
    if (page.changeFrequency !== undefined) entry.changeFrequency = page.changeFrequency;
    if (page.priority !== undefined) entry.priority = page.priority;
    if (page.images && page.images.length > 0) entry.images = page.images.map((image) => new URL(image, base).href);
    sitemap.push(entry);
  }
  return sitemap;
}

export interface BuildRobotsOptions {
  readonly baseUrl: string | URL;
  /** Resolved against `baseUrl`. Defaults to `sitemap.xml`, the file Next.js writes for `app/sitemap.ts`. */
  readonly sitemapPath?: string | readonly string[];
  readonly userAgent?: string | readonly string[];
  readonly allow?: readonly string[];
  readonly disallow?: readonly string[];
}

/**
 * Builds the return value of `app/robots.ts`. With `output: 'export'`, the route file needs
 * `export const dynamic = 'force-static'`. Crawlers read `robots.txt` only at the origin root.
 */
export function buildRobots(options: BuildRobotsOptions): MetadataRoute.Robots {
  const base = toSiteBase(options.baseUrl);
  const paths = options.sitemapPath ?? 'sitemap.xml';
  const sitemaps = (typeof paths === 'string' ? [paths] : [...paths]).map((path) => new URL(path, base).href);
  const userAgent = options.userAgent ?? '*';
  const rule: { userAgent: string | string[]; allow: string[]; disallow?: string[] } = {
    userAgent: typeof userAgent === 'string' ? userAgent : [...userAgent],
    allow: [...(options.allow ?? ['/'])],
  };
  if (options.disallow && options.disallow.length > 0) {
    rule.disallow = [...options.disallow];
  }
  const robots: MetadataRoute.Robots = { rules: rule };
  if (sitemaps.length > 0) {
    robots.sitemap = sitemaps.length === 1 ? sitemaps[0] : sitemaps;
  }
  return robots;
}

export interface RobotsTxtOptions {
  readonly siteUrl: string | URL;
  /** Resolved against `siteUrl`. Defaults to `sitemap.xml`. */
  readonly sitemapPath?: string;
  readonly disallow?: readonly string[];
  readonly allow?: readonly string[];
}

/** Plain `robots.txt` text, for places without the Next.js metadata routes (for example a Worker). */
export function buildRobotsTxt(options: RobotsTxtOptions): string {
  const base = toSiteBase(options.siteUrl);
  const sitemapUrl = new URL(options.sitemapPath ?? 'sitemap.xml', base).href;
  const lines: string[] = ['User-agent: *'];
  const allows = options.allow ?? ['/'];
  for (const path of allows) {
    lines.push(`Allow: ${path}`);
  }
  for (const path of options.disallow ?? []) {
    lines.push(`Disallow: ${path}`);
  }
  lines.push('', `Sitemap: ${sitemapUrl}`);
  return `${lines.join('\n')}\n`;
}
