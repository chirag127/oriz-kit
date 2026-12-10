export interface SeoSiteConfig {
  readonly name: string;
  /** Base URL of the site, for example `https://oriz.in` or `https://oriz.in/pdf/` for a folder app. */
  readonly url: string;
  readonly tagline?: string;
  /** Default description for pages that set none (falls back to `tagline`). */
  readonly description?: string;
  readonly locale?: string;
  /** Default Open Graph image, resolved against `url`. Defaults to `og-default.png`. */
  readonly defaultOgImage?: string;
  /** Organization logo, resolved against `url`. Defaults to `pwa-512.png`. */
  readonly logoPath?: string;
  /** Twitter / X handle, with or without the leading `@`. */
  readonly twitterHandle?: string;
}

export type JsonLdObject = Readonly<Record<string, unknown>>;

export type TrailingSlash = 'always' | 'never' | 'preserve';

export interface SeoPageInput {
  readonly title: string;
  readonly description: string;
  readonly path?: string;
  readonly image?: string;
  readonly type?: 'website' | 'article';
  readonly noindex?: boolean;
  readonly includeOrganization?: boolean;
  readonly trailingSlash?: TrailingSlash;
  readonly jsonLd?: readonly JsonLdObject[];
}

export interface ResolvedSeoMeta {
  readonly fullTitle: string;
  readonly description: string;
  readonly canonical: string;
  readonly imageUrl: string;
  readonly type: 'website' | 'article';
  readonly noindex: boolean;
  readonly siteName: string;
  readonly locale: string;
  readonly jsonLd: readonly JsonLdObject[];
}

/**
 * Returns the site URL as a base for relative paths: no query or hash, and a trailing slash on the
 * path, so `new URL('favicon.ico', base)` stays inside a folder app such as `https://oriz.in/pdf/`.
 */
export function toSiteBase(siteUrl: string | URL): URL {
  const base = new URL(siteUrl instanceof URL ? siteUrl.href : siteUrl);
  base.hash = '';
  base.search = '';
  if (!base.pathname.endsWith('/')) {
    base.pathname = `${base.pathname}/`;
  }
  return base;
}

export function normalizePathname(pathname: string, trailingSlash: TrailingSlash = 'preserve'): string {
  const withLeading = pathname.startsWith('/') ? pathname : `/${pathname}`;
  if (trailingSlash === 'preserve' || withLeading === '/') {
    return withLeading;
  }
  if (trailingSlash === 'always') {
    const lastSegment = withLeading.split('/').pop() ?? '';
    if (lastSegment.includes('.')) {
      return withLeading;
    }
    return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
  }
  return withLeading.endsWith('/') ? withLeading.slice(0, -1) || '/' : withLeading;
}

/**
 * Absolute canonical URL for `path`. A path starting with `/` is taken from the origin; a relative path
 * is resolved inside the site URL. Query and hash are dropped.
 */
export function resolveCanonicalUrl(
  siteUrl: string | URL,
  path: string = '/',
  trailingSlash: TrailingSlash = 'preserve',
): string {
  const resolved = new URL(path, toSiteBase(siteUrl));
  resolved.hash = '';
  resolved.search = '';
  resolved.pathname = normalizePathname(resolved.pathname, trailingSlash);
  return resolved.href;
}

export function formatPageTitle(title: string, siteName: string, tagline?: string): string {
  if (title === siteName) {
    return tagline ? `${siteName}: ${tagline}` : siteName;
  }
  return `${title} | ${siteName}`;
}

export function normalizeTwitterHandle(handle: string): string {
  const trimmed = handle.trim();
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

const JSON_LD_ESCAPES: Readonly<Record<string, string>> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

/**
 * JSON for a `<script type="application/ld+json">` body. `<`, `>`, `&`, U+2028 and U+2029 are written as
 * `\uXXXX` escapes, so a value can never close the script tag. The output is still valid JSON.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (char) => JSON_LD_ESCAPES[char] ?? char);
}

export function organizationJsonLd(options: {
  readonly name: string;
  readonly url: string;
  readonly logo?: string;
  readonly sameAs?: readonly string[];
}): JsonLdObject {
  const record: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: options.name,
    url: options.url,
  };
  if (options.logo) {
    record.logo = options.logo;
  }
  if (options.sameAs && options.sameAs.length > 0) {
    record.sameAs = [...options.sameAs];
  }
  return record;
}

/** Framework-free SEO values for one page. `buildMetadata` turns them into a Next.js `Metadata` object. */
export function buildSeoMeta(site: SeoSiteConfig, page: SeoPageInput): ResolvedSeoMeta {
  const base = toSiteBase(site.url);
  const canonical = resolveCanonicalUrl(base, page.path ?? base.pathname, page.trailingSlash ?? 'preserve');
  const imagePath = page.image ?? site.defaultOgImage ?? 'og-default.png';
  const imageUrl = new URL(imagePath, base).href;
  const fullTitle = formatPageTitle(page.title, site.name, site.tagline);
  const includeOrganization = page.includeOrganization ?? true;

  const jsonLd: JsonLdObject[] = [];
  if (includeOrganization) {
    jsonLd.push(
      organizationJsonLd({
        name: site.name,
        url: base.href,
        logo: new URL(site.logoPath ?? 'pwa-512.png', base).href,
      }),
    );
  }
  if (page.jsonLd) {
    jsonLd.push(...page.jsonLd);
  }

  return {
    fullTitle,
    description: page.description,
    canonical,
    imageUrl,
    type: page.type ?? 'website',
    noindex: page.noindex ?? false,
    siteName: site.name,
    locale: site.locale ?? 'en_US',
    jsonLd,
  };
}
