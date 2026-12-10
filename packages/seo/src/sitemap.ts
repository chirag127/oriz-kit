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
 * Builds a `filter(page)` callback for `@astrojs/sitemap`.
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

export interface RobotsTxtOptions {
  readonly siteUrl: string | URL;
  readonly sitemapPath?: string;
  readonly disallow?: readonly string[];
  readonly allow?: readonly string[];
}

export function buildRobotsTxt(options: RobotsTxtOptions): string {
  const base = options.siteUrl instanceof URL ? options.siteUrl : new URL(options.siteUrl);
  const sitemapUrl = new URL(options.sitemapPath ?? '/sitemap-index.xml', base).href;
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
