// Data model for the Oriz shell parts. Astro (src/astro/*.astro) and React (src/shell/*.tsx) both call these
// functions, so the two render the same items in the same order.

export type NavItem = { label: string; href: string };

/** A destination in header navigation; descriptions also become palette hints. */
export type HeaderNavLink = NavItem & { description?: string };

/** A native disclosure containing ordinary destination links. Empty groups are omitted. */
export interface HeaderNavGroup {
  label: string;
  items: readonly HeaderNavLink[];
}

export type HeaderNavItem = HeaderNavLink | HeaderNavGroup;

export type HeaderNavGroupModel = HeaderNavGroup & { current: boolean };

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
  /** Site name. Also the section label unless `section` is set. */
  name: string;
  homeHref: string;
  section?: string;
  /** Kept for older callers; not rendered. */
  badge?: string;
  /** Direct links or disclosure groups, in display order. Repeated labels and destinations are dropped. */
  nav?: readonly HeaderNavItem[];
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
  /** Optional license name and its source destination. */
  license?: string;
  sourceHref?: string;
  /** Optional home destination, shown first in More. */
  home?: NavItem;
  /** Legal destinations; none are supplied by the core. */
  legal?: readonly NavItem[];
  /** Base URL for root-relative legal destinations. */
  legalBase?: string;
}

export interface TocItem {
  id: string;
  label: string;
  /** Heading level: 2 (default), 3 or 4. */
  depth?: number;
}


/** Optional category accents; labels and icons carry meaning independently of color. */
export type LinkCardTone = 'violet' | 'blue' | 'emerald' | 'amber' | 'rose';

export interface LinkCardItem<TIcon = unknown> {
  title: string;
  href: string;
  description?: string;
  icon?: TIcon;
  /** Small badge or count after the title. */
  badge?: string | number;
  /** Opt-in category accent. Omit to retain the ordinary card presentation. */
  tone?: LinkCardTone;
  /** Show an arrow on the right. */
  arrow?: boolean;
  /**
   * Open in a new tab with rel="noopener noreferrer", an external-link icon and the screen-reader text
   * "(opens in a new tab)". Default: true for an absolute http(s) URL to another host.
   * Pass false to keep such a link in the same tab.
   */
  external?: boolean;
}

export type CardGridCols = 2 | 3 | 4;

/** A landing-page link, with the same new-tab policy as link cards. */
export interface LandingLinkItem extends NavItem {
  external?: boolean;
  arrow?: 'right' | 'down';
}

export interface LandingAction extends LandingLinkItem {
  variant?: 'primary' | 'secondary';
}

export interface StatPanelProps {
  label: string;
  eyebrow?: string;
  stats: readonly { label: string; value: string | number }[];
  description?: string;
  link?: LandingLinkItem;
}

/** A concrete task destination, with the same new-tab policy as a link card. */
export type TaskItem<TIcon = unknown> = Readonly<Pick<LinkCardItem<TIcon>, 'title' | 'href' | 'icon' | 'tone' | 'external'> & { description: string }>;

export interface TaskPanelProps<TIcon = unknown> {
  /** Visible heading and accessible name of the navigation. */
  label: string;
  items: readonly TaskItem<TIcon>[];
  /** Optional next destination after the task rows. */
  link?: LandingLinkItem;
}

export interface LandingHeroProps<TIcon = unknown> {
  /** Compact editorial layout with open task rows; omitted keeps the original presentation. */
  variant?: 'directory';
  titleId: string;
  title: string;
  titleAccent?: string;
  eyebrow?: string;
  description?: string;
  actions?: readonly LandingAction[];
  tasks?: TaskPanelProps<TIcon>;
  summary?: StatPanelProps;
}

export interface SectionHeadingProps {
  id: string;
  title: string;
  eyebrow?: string;
  description?: string;
  link?: LandingLinkItem;
}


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

/** Every configured header destination, including grouped links, for path-prefix resolution. */
export function headerHrefs(props: HeaderProps): string[] {
  return [props.homeHref, ...(props.nav ?? []).flatMap((item) =>
    'items' in item ? item.items.map((link) => link.href) : [item.href]),
    ...(props.tools ?? []).map((item) => item.href), ...sidebarHrefs(props.sidebar)];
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

const bareHost = (host: string): string => host.toLowerCase().replace(/^www\./, '');

/**
 * True when a card link should open in a new tab. An explicit `external` wins. Otherwise an absolute http(s) or
 * protocol-relative URL is external unless its host matches `host` (the current site host).
 */
export function isExternalHref(href: string, external?: boolean, host?: string): boolean {
  if (external !== undefined) return external;
  const m = /^(?:https?:)?\/\/([^/?#:]+)/i.exec(href.trim());
  if (!m) return false;
  const h = bareHost(m[1]);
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
  /** The group contains the current destination (including deeper pages). */
  current?: boolean;
}

export interface HeaderModel {
  sectionLabel: string;
  nav: (HeaderNavLink | HeaderNavGroupModel)[];
  tools: NavItem[];
  toolsLabel: string;
  /** Phone menu: home link and nav items. */
  menuTop: NavItem[];
  /** Phone menu: grouped navigation, sidebar groups, then remaining legacy tools. */
  menuSections: MenuSection[];
  palette: PaletteItem[];
}

export function headerModel(props: HeaderProps, current?: string): HeaderModel {
  const sectionLabel = props.section ?? props.name;
  const nav: HeaderModel['nav'] = [];
  const navLabels = new Set<string>();
  const navSeen = new Set<string>();
  const groupCurrent = (items: readonly NavItem[]) => items.some((item) => {
    const path = pathKey(item.href);
    return isCurrentPath(item.href, current) ||
      (current !== undefined && isInternalHref(path) && path !== '/' && pathKey(current).startsWith(`${path}/`));
  });
  for (const item of props.nav ?? []) {
    const label = item.label.trim();
    const key = label.toLowerCase();
    if (!label || navLabels.has(key)) continue;
    if ('items' in item) {
      const items = dedupe(item.items, hrefKey, navSeen);
      if (items.length === 0) continue;
      nav.push({ label, items, current: groupCurrent(items) });
    } else {
      if (navSeen.has(hrefKey(item))) continue;
      navSeen.add(hrefKey(item));
      nav.push({ ...item, label });
    }
    navLabels.add(key);
  }
  const wanted = props.toolsLabel ?? 'More tools';
  const toolsLabel = navLabels.has(wanted.trim().toLowerCase()) ? 'More tools' : wanted;
  const tools = dedupe(props.tools ?? [], hrefKey, navSeen);
  const direct = nav.filter((item): item is HeaderNavLink => !('items' in item));
  const groups = nav.filter((item): item is HeaderNavGroupModel => 'items' in item);
  const sections = sidebarSections(props.sidebar ?? {}, current);

  // The phone-menu home link is dropped when its label repeats another menu label ("Home" hub, "Home" page).
  const home: NavItem = { label: props.allLabel ?? 'Home', href: props.homeHref };
  const otherLabels = new Set(
    [...direct, ...groups.flatMap((g) => g.items), ...tools, ...sections.flatMap((s) => s.items.flatMap((i) => [i, ...sidebarChildren(i, current)]))]
      .filter((item) => hrefKey(item) !== hrefKey(home))
      .map(labelKey),
  );
  const groupedHrefs = new Set(groups.flatMap((g) => g.items.map(hrefKey)));
  const top = otherLabels.has(labelKey(home)) || groupedHrefs.has(hrefKey(home)) ? direct : [home, ...direct];

  const menuSeen = new Set<string>();
  const menuTop = dedupe(top, hrefKey, menuSeen);
  const menuSections: MenuSection[] = groups.map((group) => ({
    label: group.label,
    items: dedupe(group.items, hrefKey, menuSeen),
    collapsible: true,
    open: group.current,
    current: group.current,
  }));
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
      ...groups.flatMap((group) => group.items.map(({ description, ...item }) => ({
        ...item, group: group.label, ...(description ? { hint: description } : {}),
      }))),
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
  if (tools.length > 0) nav.push({ label: toolsLabel, items: tools, current: groupCurrent(tools) });
  return { sectionLabel, nav, tools, toolsLabel, menuTop, menuSections, palette };
}

export interface FooterColumn {
  title: string;
  items: NavItem[];
}

/** `href` under `base` when it is root-relative. */
const underBase = (href: string, base: string): string =>
  base && isInternalHref(href) ? `${base.replace(/\/+$/, '')}${href}` : href;

/**
 * Footer columns: the site columns, then "More" (optional home first) and "Legal". A site column titled
 * "More" or "Legal" joins the kit column of that name, and site columns with the same title join each other, so
 * every footer landmark label is unique. A link whose href is already in the footer is dropped.
 */
export function footerColumns(props: FooterProps, legal: readonly NavItem[] = props.legal ?? []): FooterColumn[] {
  const legalItems = legal.map((l) => ({ ...l, href: underBase(l.href, props.legalBase ?? '') }));
  const home = props.home ? [props.home] : [];
  const seen = new Set([...legalItems, ...home].map(hrefKey));
  const more: FooterColumn = { title: 'More', items: home };
  const legalCol: FooterColumn = { title: 'Legal', items: legalItems };
  const site: FooterColumn[] = [];
  const add = (title: string, items: readonly NavItem[]) => {
    const key = title.trim().toLowerCase();
    const kept = dedupe(items, hrefKey, seen);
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
