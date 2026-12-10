export interface SeoSiteConfig {
  readonly name: string;
  readonly url: string;
  readonly tagline?: string;
  readonly locale?: string;
  readonly defaultOgImage?: string;
  readonly logoPath?: string;
}

export type JsonLdObject = Readonly<Record<string, unknown>>;

export interface SeoPageInput {
  readonly title: string;
  readonly description: string;
  readonly path?: string;
  readonly image?: string;
  readonly type?: 'website' | 'article';
  readonly noindex?: boolean;
  readonly includeOrganization?: boolean;
  readonly trailingSlash?: 'always' | 'never' | 'preserve';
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

export function normalizePathname(
  pathname: string,
  trailingSlash: 'always' | 'never' | 'preserve' = 'preserve',
): string {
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

export function resolveCanonicalUrl(
  siteUrl: string | URL,
  path: string = '/',
  trailingSlash: 'always' | 'never' | 'preserve' = 'preserve',
): string {
  const base = siteUrl instanceof URL ? siteUrl : new URL(siteUrl);
  const resolved = new URL(path, base);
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

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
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

export function buildSeoMeta(site: SeoSiteConfig, page: SeoPageInput): ResolvedSeoMeta {
  const base = new URL(site.url);
  const canonical = resolveCanonicalUrl(base, page.path ?? '/', page.trailingSlash ?? 'preserve');
  const imagePath = page.image ?? site.defaultOgImage ?? '/og-default.png';
  const imageUrl = new URL(imagePath, base).href;
  const fullTitle = formatPageTitle(page.title, site.name, site.tagline);
  const includeOrganization = page.includeOrganization ?? true;

  const jsonLd: JsonLdObject[] = [];
  if (includeOrganization) {
    jsonLd.push(
      organizationJsonLd({
        name: site.name,
        url: site.url,
        logo: new URL(site.logoPath ?? '/pwa-512.png', base).href,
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
