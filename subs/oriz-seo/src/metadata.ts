// Next.js App Router Metadata builder. `next` is a type-only import, so this module has no runtime dependency.
import type { Metadata } from 'next';
import { buildSeoMeta, normalizeTwitterHandle, type SeoSiteConfig, type TrailingSlash, toSiteBase } from './meta.js';

export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

export interface SiteConfig extends SeoSiteConfig {
  /**
   * Icons for every page. Defaults to `favicon.ico` and `apple-touch-icon.png` under the site URL.
   * Pass `false` to leave icons to the Next.js file conventions (`app/icon.png`, `app/apple-icon.png`).
   */
  readonly icons?: Metadata['icons'] | false;
  /** Web app manifest URL, resolved against the site URL. Defaults to `manifest.webmanifest`. `false` omits it. */
  readonly manifest?: string | false;
}

export interface PageInput {
  readonly title: string;
  readonly description: string;
  /** Page path. Pass it on every page: Next.js metadata cannot read the current URL during a static export. */
  readonly path?: string;
  readonly image?: string;
  readonly imageAlt?: string;
  readonly type?: 'website' | 'article';
  readonly noindex?: boolean;
  readonly nofollow?: boolean;
  /** Defaults to `always`, which matches `trailingSlash: true` in `next.config`. */
  readonly trailingSlash?: TrailingSlash;
  /** Article pages only (ISO 8601). */
  readonly publishedTime?: string;
  readonly modifiedTime?: string;
  readonly authors?: readonly string[];
  readonly keywords?: readonly string[];
}

export interface BuildMetadataInput {
  readonly site: SiteConfig;
  /** Leave it out in the root layout: the result then holds the default title and the title template. */
  readonly page?: PageInput;
}

export function titleTemplate(siteName: string): string {
  return `%s | ${siteName}`;
}

/**
 * Builds the Next.js `Metadata` for the root layout (no `page`) or for one page.
 * Use it as `export const metadata = buildMetadata({ site, page })` or return it from `generateMetadata`.
 */
export function buildMetadata({ site, page }: BuildMetadataInput): Metadata {
  const base = toSiteBase(site.url);
  const absolute = (path: string): string => new URL(path, base).href;
  const description = page?.description ?? site.description ?? site.tagline;
  const meta = buildSeoMeta(site, {
    title: page?.title ?? site.name,
    description: description ?? '',
    path: page?.path ?? base.pathname,
    image: page?.image,
    type: page?.type,
    noindex: page?.noindex,
    trailingSlash: page?.trailingSlash ?? 'always',
    includeOrganization: false,
  });

  const template = titleTemplate(site.name);
  const imageAlt = page?.imageAlt ?? meta.fullTitle;
  const ogImage = { url: meta.imageUrl, width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT, alt: imageAlt };
  const ogBase = {
    siteName: meta.siteName,
    locale: meta.locale,
    title: meta.fullTitle,
    url: meta.canonical,
    images: [ogImage],
    ...(description ? { description } : {}),
  };
  const openGraph: NonNullable<Metadata['openGraph']> =
    meta.type === 'article'
      ? {
          ...ogBase,
          type: 'article',
          ...(page?.publishedTime ? { publishedTime: page.publishedTime } : {}),
          ...(page?.modifiedTime ? { modifiedTime: page.modifiedTime } : {}),
          ...(page?.authors && page.authors.length > 0 ? { authors: [...page.authors] } : {}),
        }
      : { ...ogBase, type: 'website' };

  const handle = site.twitterHandle ? normalizeTwitterHandle(site.twitterHandle) : undefined;
  const twitter: NonNullable<Metadata['twitter']> = {
    card: 'summary_large_image',
    title: meta.fullTitle,
    images: [{ url: meta.imageUrl, alt: imageAlt }],
    ...(description ? { description } : {}),
    ...(handle ? { site: handle, creator: handle } : {}),
  };

  const metadata: Metadata = {
    metadataBase: base,
    applicationName: site.name,
    title: page ? { absolute: meta.fullTitle, template } : { default: meta.fullTitle, template },
    alternates: { canonical: meta.canonical },
    robots: { index: !meta.noindex, follow: !(page?.nofollow ?? false) },
    openGraph,
    twitter,
  };
  if (description) {
    metadata.description = description;
  }
  if (page?.keywords && page.keywords.length > 0) {
    metadata.keywords = [...page.keywords];
  }
  if (site.icons !== false) {
    metadata.icons = site.icons ?? { icon: absolute('favicon.ico'), apple: absolute('apple-touch-icon.png') };
  }
  if (site.manifest !== false) {
    metadata.manifest = absolute(site.manifest ?? 'manifest.webmanifest');
  }
  return metadata;
}
