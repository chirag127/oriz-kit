// Data model for the Oriz shell parts. Astro (src/astro/*.astro) and React (src/shell/*.tsx) both call these
// functions, so the two render the same items in the same order.
import type { ComponentType } from 'react';

export type NavItem = { label: string; href: string };

/** A sidebar item. Optional child items show one level deeper while the item or one of its children is current. */
export type SidebarItem = NavItem & { items?: readonly NavItem[] };

/** One entry in the Ctrl+K search. `group` is the heading it sits under; `hint` is a short muted note. */
export type PaletteItem = NavItem & { group?: string; hint?: string };

export interface SidebarNavGroup {
  /** Small muted heading above the group. */
  label: string;
  items: readonly SidebarItem[];
  /** Render as <details>/<summary> so the group opens and closes (long menus), in the sidebar and the phone menu. */
  collapsible?: boolean;
  /** Start open. Default: open when the group holds the current page. */
  open?: boolean;
}

export interface SidebarProps {
  /** Items with no heading, shown first. */
  items?: readonly SidebarItem[];
  groups?: readonly SidebarNavGroup[];
  /** aria-label of the <nav>. Default "Sidebar" (the header nav is "Sections"; landmark labels must differ). */
  label?: string;
  /** Current path. Astro default: Astro.url.pathname under the site URL prefix (see `pathPrefix`). */
  currentPath?: string;
  /**
   * URL prefix the site is served under, for example "/shop". It is added to the current path unless the path
   * already starts with it. Astro default: the Astro `base`, else the ORIZ_PATH_PREFIX build variable (the same rule
   * as the BaseLayout canonical URL); it is not added to an explicit `currentPath`. React default: none.
   */
  pathPrefix?: string;
}

export interface HeaderProps {
  /** Site name, for example "Oriz Text Tools". The part after "Oriz" is the section label unless `section` is set. */
  name: string;
  homeHref: string;
  section?: string;
  /** Kept for older callers; not rendered. */
  badge?: string;
  /** Section links: the section home first, then its main pages. Items with a repeated label are dropped. */
  nav?: readonly NavItem[];
  /** Optional dropdown after the nav items. Items whose href is already in `nav` are dropped. */
  tools?: readonly NavItem[];
  /** Dropdown label. Default "More tools". If it repeats a nav label, "More tools" is used instead. */
  toolsLabel?: string;
  navLabel?: string;
  /**
   * Label of the home link at the top of the phone menu. Default "Home". The link is left out when its label repeats
   * another menu label (the logo still links home).
   */
  allLabel?: string;
  searchLabel?: string;
  /** Extra entries for the one kit search (for example docs sections). No second search box. */
  searchItems?: readonly PaletteItem[];
  /** Sidebar items and groups. On phones they appear in the header menu. */
  sidebar?: SidebarProps;
  /** Current path. Astro default: Astro.url.pathname under the site URL prefix (see `pathPrefix`). */
  currentPath?: string;
  /** URL prefix the site is served under. Same rule as `SidebarProps.pathPrefix`. */
  pathPrefix?: string;
}

export interface FooterProps {
  name: string;
  blurb: string;
  sectionTitle?: string;
  links?: readonly NavItem[];
  toolsTitle?: string;
  tools?: readonly NavItem[];
  more?: readonly NavItem[];
  credit?: string;
  /** Link behind the license name. Default https://github.com/chirag127. */
  sourceHref?: string;
  /**
   * Where the legal pages live. Default "" (links stay /legal/...). A site on another domain passes
   * "https://oriz.in".
   */
  legalBase?: string;
}

export interface TocItem {
  id: string;
  label: string;
  /** Heading level: 2 (default), 3 or 4. */
  depth?: number;
}

/** An icon component such as a lucide-react icon (`import { FileTextIcon } from 'lucide-react'`). */
export type IconComponent = ComponentType<{ className?: string }>;

export interface LinkCardItem {
  title: string;
  href: string;
  description?: string;
  icon?: IconComponent;
  /** Small badge or count after the title. */
  badge?: string | number;
  /** Show an arrow on the right. */
  arrow?: boolean;
  /**
   * Open in a new tab with rel="noopener noreferrer", an external-link icon and the screen-reader text
   * "(opens in a new tab)". Default: true for an absolute http(s) URL to another host (oriz.in and its
   * subdomains count as the same site). Pass false to keep such a link in the same tab.
   */
  external?: boolean;
}

export type CardGridCols = 2 | 3 | 4;

/** License of every Oriz site and of this kit. */
export const ORIZ_LICENSE = 'AGPL-3.0-or-later';
export const ORIZ_SOURCE_URL = 'https://github.com/chirag127';
export const ORIZ_HOME_URL = 'https://oriz.in/';

/** Root legal pages shared by every oriz.in site. /legal/cookies/ says there are no analytics cookies. */
export const LEGAL_LINKS: readonly NavItem[] = [
  { label: 'Privacy policy', href: '/legal/privacy/' },
  { label: 'Terms of use', href: '/legal/terms/' },
  { label: 'Cookies', href: '/legal/cookies/' },
];

const pathKey = (href: string): string => href.replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';
const hrefKey = (item: NavItem): string => item.href.replace(/\/+(?=$|[?#])/, '') || '/';
const labelKey = (item: NavItem): string => item.label.trim().toLowerCase();

/** True when `href` points at the current page. Trailing slashes, query and hash are ignored. */
export function isCurrentPath(href: string, current: string | undefined): boolean {
  return current !== undefined && current !== '' && pathKey(href) === pathKey(current);
}

/** A URL prefix as "" or "/shop" (one leading slash, no trailing slash). */
export function normalizePathPrefix(prefix: string | undefined): string {
  const p = (prefix ?? '').trim().replace(/^\/+|\/+$/g, '');
  return p ? `/${p}` : '';
}

/** `pathname` under `prefix`, unless it already starts with it. `withPathPrefix('/x/', '/shop')` is "/shop/x/". */
export function withPathPrefix(pathname: string, prefix: string | undefined): string {
  const p = normalizePathPrefix(prefix);
  if (!p || pathname === p || pathname.startsWith(`${p}/`)) return pathname;
  return `${p}${pathname.startsWith('/') ? '' : '/'}${pathname}`;
}

/** ORIZ_PATH_PREFIX from the build environment, or "" (browsers have no process). */
export function envPathPrefix(): string {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env?.ORIZ_PATH_PREFIX ?? '';
}

/**
 * The URL prefix an Astro site is served under: the Astro base (`import.meta.env.BASE_URL`), else ORIZ_PATH_PREFIX.
 * Same rule as the BaseLayout canonical URL.
 */
export function sitePathPrefix(baseUrl?: string, env: string = envPathPrefix()): string {
  return normalizePathPrefix(baseUrl) || normalizePathPrefix(env);
}

/**
 * The current path the Astro parts use: an explicit `currentPath` (with an explicit `pathPrefix` only), else the
 * request path under `pathPrefix` or the site prefix. When `hrefs` (the links the part renders) is given and none
 * matches the prefixed path but one matches the plain request path, the plain path is used: older sites whose links
 * leave the prefix out keep their current page.
 */
export function shellCurrentPath(
  props: { currentPath?: string; pathPrefix?: string },
  requestPath: string,
  baseUrl?: string,
  env: string = envPathPrefix(),
  hrefs?: readonly string[],
): string {
  if (props.currentPath !== undefined) return withPathPrefix(props.currentPath, props.pathPrefix);
  const prefixed = withPathPrefix(requestPath, props.pathPrefix ?? sitePathPrefix(baseUrl, env));
  if (!hrefs || prefixed === requestPath) return prefixed;
  const hit = (path: string) => hrefs.some((h) => isCurrentPath(h, path));
  return !hit(prefixed) && hit(requestPath) ? requestPath : prefixed;
}

/** Every href in sidebar props: items, group items and their child items. */
export function sidebarHrefs(props: SidebarProps | undefined): string[] {
  const all = [...(props?.items ?? []), ...(props?.groups ?? []).flatMap((g) => g.items)];
  return all.flatMap((i) => [i.href, ...(i.items ?? []).map((k) => k.href)]);
}

/** True for a root-relative link ("/x/"), the kind a router link component (next/link) can handle. */
export function isInternalHref(href: string): boolean {
  return href.startsWith('/') && !href.startsWith('//');
}

const ORIZ_HOST = /(^|\.)oriz\.in$/i;
const bareHost = (host: string): string => host.toLowerCase().replace(/^www\./, '');

/**
 * True when a card link should open in a new tab. An explicit `external` wins. Otherwise an absolute http(s) or
 * protocol-relative URL is external unless its host is oriz.in (or a subdomain) or `host` (the current site host).
 */
export function isExternalHref(href: string, external?: boolean, host?: string): boolean {
  if (external !== undefined) return external;
  const m = /^(?:https?:)?\/\/([^/?#:]+)/i.exec(href.trim());
  if (!m) return false;
  const h = bareHost(m[1]);
  if (ORIZ_HOST.test(h)) return false;
  return host === undefined || host === '' || h !== bareHost(host);
}

function dedupe<T extends NavItem>(items: readonly T[], key: (item: T) => string, seen = new Set<string>()): T[] {
  return items.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Child items of a sidebar item to show: all of them while the item or one of its children is current. */
export function sidebarChildren(item: SidebarItem, current?: string): NavItem[] {
  const kids = item.items ?? [];
  if (kids.length === 0) return [];
  const open = isCurrentPath(item.href, current) || kids.some((k) => isCurrentPath(k.href, current));
  return open ? [...kids] : [];
}

const holdsCurrent = (items: readonly SidebarItem[], current?: string): boolean =>
  items.some(
    (item) => isCurrentPath(item.href, current) || (item.items ?? []).some((k) => isCurrentPath(k.href, current)),
  );

export interface SidebarSection {
  label?: string;
  items: SidebarItem[];
  collapsible: boolean;
  open: boolean;
}

export function sidebarSections(props: SidebarProps, current?: string): SidebarSection[] {
  const out: SidebarSection[] = [];
  if (props.items && props.items.length > 0) out.push({ items: [...props.items], collapsible: false, open: true });
  for (const group of props.groups ?? []) {
    if (group.items.length === 0) continue;
    out.push({
      label: group.label,
      items: [...group.items],
      collapsible: group.collapsible === true,
      open: group.open ?? holdsCurrent(group.items, current),
    });
  }
  return out;
}

/** A phone-menu item. `children` are the sidebar child items shown under it (only while it or a child is current). */
export type MenuItem = NavItem & { children?: NavItem[] };

export interface MenuSection {
  label?: string;
  items: MenuItem[];
  /** Render as <details>/<summary> (a sidebar group marked collapsible). */
  collapsible?: boolean;
  /** Start open (the group holds the current page, or the group sets `open`). */
  open?: boolean;
}

export interface HeaderModel {
  sectionLabel: string;
  nav: NavItem[];
  tools: NavItem[];
  toolsLabel: string;
  /** Phone menu: home link and nav items. */
  menuTop: NavItem[];
  /** Phone menu: the sidebar groups, then the tools dropdown, each under its heading. */
  menuSections: MenuSection[];
  palette: PaletteItem[];
}

export function headerModel(props: HeaderProps, current?: string): HeaderModel {
  const sectionLabel = props.section ?? props.name.replace(/^oriz\s*/i, '');
  const nav = dedupe(props.nav ?? [], labelKey);
  const navLabels = new Set(nav.map(labelKey));
  const wanted = props.toolsLabel ?? 'More tools';
  const toolsLabel = navLabels.has(wanted.trim().toLowerCase()) ? 'More tools' : wanted;
  const tools = dedupe(props.tools ?? [], hrefKey, new Set(nav.map(hrefKey)));
  const sections = sidebarSections(props.sidebar ?? {}, current);

  // The phone-menu home link is dropped when its label repeats another menu label ("Home" hub, "Home" page).
  const home: NavItem = { label: props.allLabel ?? 'Home', href: props.homeHref };
  const otherLabels = new Set(
    [...nav, ...tools, ...sections.flatMap((s) => s.items.flatMap((i) => [i, ...sidebarChildren(i, current)]))]
      .filter((item) => hrefKey(item) !== hrefKey(home))
      .map(labelKey),
  );
  const top = otherLabels.has(labelKey(home)) ? nav : [home, ...nav];

  const menuSeen = new Set<string>();
  const menuTop = dedupe(top, hrefKey, menuSeen);
  const menuSections: MenuSection[] = [];
  for (const s of sections) {
    const items: MenuItem[] = [];
    for (const item of s.items) {
      const kids = sidebarChildren(item, current);
      const keep = !menuSeen.has(hrefKey(item));
      if (keep) menuSeen.add(hrefKey(item));
      const children = dedupe(kids, hrefKey, menuSeen);
      if (keep)
        items.push(
          children.length > 0
            ? { label: item.label, href: item.href, children }
            : { label: item.label, href: item.href },
        );
      else items.push(...children);
    }
    if (items.length > 0)
      menuSections.push(
        s.collapsible ? { label: s.label, items, collapsible: true, open: s.open } : { label: s.label, items },
      );
  }
  const menuTools = dedupe(tools, hrefKey, menuSeen);
  if (menuTools.length > 0) menuSections.push({ label: toolsLabel, items: menuTools });

  const palette = dedupe<PaletteItem>(
    [
      ...menuTop.map((item) => ({ ...item, group: 'Pages' })),
      ...tools.map((item) => ({ ...item, group: toolsLabel })),
      ...sections.flatMap((s) =>
        s.items.flatMap((item) =>
          [item, ...(item.items ?? [])].map((i) => ({ label: i.label, href: i.href, group: s.label ?? 'Pages' })),
        ),
      ),
      ...(props.searchItems ?? []).map((item) => ({ ...item, group: item.group ?? 'More' })),
    ],
    hrefKey,
  );
  return { sectionLabel, nav, tools, toolsLabel, menuTop, menuSections, palette };
}

export interface FooterColumn {
  title: string;
  items: NavItem[];
}

/** Old sites pass "Source code (MIT)". The license is AGPL-3.0-or-later, so the MIT note is dropped. */
const fixLabel = (item: NavItem): NavItem => ({
  ...item,
  label: item.label.replace(/\s*\(MIT\)/i, '').replace(/^MIT open source$/i, 'Source code'),
});

/** `href` under `base` when it is root-relative. `legalHref('/legal/terms/', 'https://oriz.in')`. */
const underBase = (href: string, base: string): string =>
  base && isInternalHref(href) ? `${base.replace(/\/+$/, '')}${href}` : href;

/**
 * Footer columns: the site columns, then the kit "More" column (Oriz home first) and "Legal". A site column titled
 * "More" or "Legal" joins the kit column of that name, and site columns with the same title join each other, so
 * every footer landmark label is unique. A link whose href is already in the footer is dropped.
 */
export function footerColumns(props: FooterProps, legal: readonly NavItem[] = LEGAL_LINKS): FooterColumn[] {
  const legalItems = legal.map((l) => ({ ...l, href: underBase(l.href, props.legalBase ?? '') }));
  const home: NavItem = { label: 'Oriz home', href: ORIZ_HOME_URL };
  const seen = new Set([...legalItems, home].map(hrefKey));
  const more: FooterColumn = { title: 'More', items: [home] };
  const legalCol: FooterColumn = { title: 'Legal', items: legalItems };
  const site: FooterColumn[] = [];
  const add = (title: string, items: readonly NavItem[]) => {
    const key = title.trim().toLowerCase();
    const kept = dedupe(items.map(fixLabel), hrefKey, seen);
    const target =
      key === 'more' ? more : key === 'legal' ? legalCol : site.find((c) => c.title.trim().toLowerCase() === key);
    if (target) target.items.push(...kept);
    else site.push({ title, items: kept });
  };
  add(props.sectionTitle ?? 'Links', props.links ?? []);
  add(props.toolsTitle ?? 'Tools', props.tools ?? []);
  add('More', props.more ?? []);
  return [...site, more, legalCol].filter((c) => c.items.length > 0);
}
