import type { ReactNode } from 'react';

/** One sidebar, footer or header link. */
export interface NavItem {
  title: string;
  href: string;
  icon?: ReactNode;
  badge?: ReactNode;
}

/** A collapsible sidebar group (sidebar-02 style). */
export interface NavGroup {
  title: string;
  items: NavItem[];
  icon?: ReactNode;
  /** Optional hub link shown last, for example "All PDF tools". It also marks the group active for any page under it. */
  hub?: NavItem;
  /** Open the group even when the current page is not in it. */
  defaultOpen?: boolean;
}

/** One breadcrumb step. The last step is the current page. */
export interface Crumb {
  title: string;
  href?: string;
}

/** The current app's local navigation, shown in the left sidebar (and the phone drawer). */
export interface SiteNav {
  /** Accessible `<nav>` label without the word "navigation" (default `"App"`). */
  label?: string;
  /** Standalone links above the groups (for example Home, All tools). */
  items?: readonly NavItem[];
  /** Collapsible groups (sidebar-02 style). */
  groups?: readonly NavGroup[];
  /** Standalone links below a separator at the bottom. */
  bottomItems?: readonly NavItem[];
}

/** True when the nav config has at least one link, so the sidebar is worth rendering. */
export function hasNavLinks(nav: SiteNav | undefined): boolean {
  if (!nav) return false;
  return (nav.items?.length ?? 0) > 0 || (nav.groups?.length ?? 0) > 0 || (nav.bottomItems?.length ?? 0) > 0;
}

/**
 * The global oriz.in sections shown in the header: Tools, Blog, Data, Cards, Help.
 * AI is not a section: AI and account options live on the settings page behind the header gear button.
 * Pass `''` as the base on oriz.in itself to get relative links that can be marked active.
 */
export function orizSections(base = 'https://oriz.in'): NavItem[] {
  const root = base.replace(/\/+$/, '');
  return [
    { title: 'Tools', href: `${root}/tools/` },
    { title: 'Blog', href: `${root}/blog/` },
    { title: 'Data', href: `${root}/data/` },
    { title: 'Cards', href: `${root}/cards/` },
    { title: 'Help', href: `${root}/help/` },
  ];
}

/** Default header sections with absolute `https://oriz.in` links (for apps on subdomains). */
export const ORIZ_SECTIONS: readonly NavItem[] = orizSections();

/** The shared settings page (AI and account) linked from the header gear button. Pass `''` on oriz.in itself. */
export function orizSettingsHref(base = 'https://oriz.in'): string {
  return `${base.replace(/\/+$/, '')}/settings/`;
}

/** Default header settings link: `https://oriz.in/settings/`. */
export const ORIZ_SETTINGS_HREF: string = orizSettingsHref();

const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:/i;

/** True for links with a scheme (`https:`, `mailto:`), which never match the current path. */
export function isExternalHref(href: string): boolean {
  return ABSOLUTE_URL.test(href) || href.startsWith('//');
}

/** Normalizes a path for comparison: no query or hash, leading slash, single slashes, trailing slash, no `index.html`. */
export function normalizePath(path: string): string {
  let p = path.trim().split(/[?#]/, 1)[0] ?? '';
  if (!p.startsWith('/')) p = `/${p}`;
  p = p.replace(/\/{2,}/g, '/').replace(/\/index\.html?$/i, '/');
  if (!p.endsWith('/') && !/\.[a-z0-9]+$/i.test(p)) p = `${p}/`;
  return p;
}

/** True when `href` points at the current page. */
export function isActiveHref(href: string, currentPath: string): boolean {
  if (isExternalHref(href)) return false;
  return normalizePath(href) === normalizePath(currentPath);
}

/** True when the current page is the section page or below it. External and root links match only exactly. */
export function isSectionActive(href: string, currentPath: string): boolean {
  if (isExternalHref(href)) return false;
  const section = normalizePath(href);
  const current = normalizePath(currentPath);
  return section === '/' ? current === '/' : current.startsWith(section);
}

/** True when the current page is one of the group's items, its hub, or a page below the hub. */
export function isGroupActive(group: NavGroup, currentPath: string): boolean {
  if (group.items.some((item) => isActiveHref(item.href, currentPath))) return true;
  if (!group.hub || isExternalHref(group.hub.href)) return false;
  const hub = normalizePath(group.hub.href);
  return hub !== '/' && normalizePath(currentPath).startsWith(hub);
}

/** Which groups start open: the active group plus any group with `defaultOpen`. */
export function groupOpenStates(groups: readonly NavGroup[], currentPath: string): boolean[] {
  return groups.map((group) => group.defaultOpen === true || isGroupActive(group, currentPath));
}
