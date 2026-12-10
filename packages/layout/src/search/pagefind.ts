/** The parts of the Pagefind JS API (https://pagefind.app/docs/api/) this package uses. */
export interface PagefindResultData {
  url: string;
  excerpt: string;
  meta?: Record<string, string | undefined>;
}

export interface PagefindSearchResult {
  id: string;
  data: () => Promise<PagefindResultData>;
}

export interface PagefindSearchResponse {
  results: PagefindSearchResult[];
}

export interface PagefindModule {
  init?: () => Promise<void> | void;
  search: (query: string, options?: object) => Promise<PagefindSearchResponse>;
  /** Resolves to null when a newer call replaced this one. */
  debouncedSearch: (query: string, options?: object, timeoutMs?: number) => Promise<PagefindSearchResponse | null>;
}

/** One row in the search palette. */
export interface SearchHit {
  url: string;
  title: string;
  excerpt: string;
}

export type PagefindImporter = (url: string) => Promise<unknown>;

/** Default bundle folder that `pagefind --site out` writes. */
export const DEFAULT_PAGEFIND_PATH = '/pagefind/';

/** URL of `pagefind.js` inside a bundle folder. */
export function pagefindUrl(bundlePath: string = DEFAULT_PAGEFIND_PATH): string {
  const base = bundlePath.endsWith('/') ? bundlePath : `${bundlePath}/`;
  return `${base}pagefind.js`;
}

function isPagefindModule(value: unknown): value is PagefindModule {
  if (typeof value !== 'object' || value === null) return false;
  const mod = value as Record<string, unknown>;
  return typeof mod.search === 'function' && typeof mod.debouncedSearch === 'function';
}

// The bundle is built next to the site, so the bundler must not try to resolve it.
const browserImporter: PagefindImporter = (url) =>
  import(/* webpackIgnore: true */ /* turbopackIgnore: true */ /* @vite-ignore */ url);

/**
 * Returns a function that loads the Pagefind bundle once and reuses it.
 * A failed load is not cached, so the next call tries again.
 */
export function createPagefindLoader(
  bundlePath: string = DEFAULT_PAGEFIND_PATH,
  importer: PagefindImporter = browserImporter,
): () => Promise<PagefindModule> {
  let pending: Promise<PagefindModule> | undefined;
  return () => {
    pending ??= (async () => {
      const url = pagefindUrl(bundlePath);
      const mod = await importer(url);
      if (!isPagefindModule(mod)) throw new Error(`${url} is not a Pagefind bundle (no search function).`);
      await mod.init?.();
      return mod;
    })().catch((error: unknown) => {
      pending = undefined;
      throw error;
    });
    return pending;
  };
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

/** Pagefind excerpts are HTML with `<mark>` tags. The palette shows them as plain text. */
export function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity] ?? entity);
}

/**
 * Pagefind run on a Next.js `out/` folder stores URLs without the app's base path (`/merge/`).
 * This puts the base path back (`/pdf/merge/`) unless the URL already has it or is absolute.
 */
export function withBasePath(url: string, basePath = ''): string {
  const base = basePath.trim().replace(/\/+$/, '');
  if (base === '' || /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//')) return url;
  const prefix = base.startsWith('/') ? base : `/${base}`;
  if (url === prefix || url.startsWith(`${prefix}/`)) return url;
  return `${prefix}${url.startsWith('/') ? url : `/${url}`}`;
}

/** Turns one Pagefind result into a palette row. */
export function toSearchHit(data: PagefindResultData): SearchHit {
  const title = data.meta?.title?.trim();
  return { url: data.url, title: title ? title : data.url, excerpt: stripTags(data.excerpt) };
}
