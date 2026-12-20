// Data model for the Oriz shell parts. Astro (src/astro/*.astro) and React (src/shell/*.tsx) both call these
// functions, so the two render the same items in the same order.
import type { ComponentType } from 'react';

export type NavItem = { label: string; href: string };

/** One entry in the Ctrl+K search. `group` is the heading it sits under; `hint` is a short muted note. */
export type PaletteItem = NavItem & { group?: string; hint?: string };

export interface SidebarNavGroup {
  /** Small muted heading above the group. */
  label: string;
  items: readonly NavItem[];
  /** Render as <details>/<summary> so the group opens and closes (long menus). */
  collapsible?: boolean;
  /** Start open. Default: open when the group holds the current page. */
  open?: boolean;
}

export interface SidebarProps {
  /** Items with no heading, shown first. */
  items?: readonly NavItem[];
  groups?: readonly SidebarNavGroup[];
  /** aria-label of the <nav>. Default "Sidebar" (the header nav is "Sections"; landmark labels must differ). */
  label?: string;
  /** Current path. Astro defaults to Astro.url.pathname. */
  currentPath?: string;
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
  /** Label of the home link at the top of the phone menu. Default "Home". */
  allLabel?: string;
  searchLabel?: string;
  /** Extra entries for the one kit search (for example docs sections). No second search box. */
  searchItems?: readonly PaletteItem[];
  /** Sidebar items and groups. On phones they appear in the header menu. */
  sidebar?: SidebarProps;
  currentPath?: string;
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
}

export type CardGridCols = 2 | 3 | 4;

/** License of every Oriz site and of this kit. */
export const ORIZ_LICENSE = 'AGPL-3.0-or-later';
export const ORIZ_SOURCE_URL = 'https://github.com/chirag127';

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

function dedupe<T extends NavItem>(items: readonly T[], key: (item: T) => string, seen = new Set<string>()): T[] {
  return items.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export interface SidebarSection {
  label?: string;
  items: NavItem[];
  collapsible: boolean;
  open: boolean;
}

export function sidebarSections(props: SidebarProps, current?: string): SidebarSection[] {
  const out: SidebarSection[] = [];
  if (props.items && props.items.length > 0) out.push({ items: [...props.items], collapsible: false, open: true });
  for (const group of props.groups ?? []) {
    if (group.items.length === 0) continue;
    const hasCurrent = group.items.some((item) => isCurrentPath(item.href, current));
    out.push({
      label: group.label,
      items: [...group.items],
      collapsible: group.collapsible === true,
      open: group.open ?? hasCurrent,
    });
  }
  return out;
}

export interface MenuSection {
  label?: string;
  items: NavItem[];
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

  const menuSeen = new Set<string>();
  const menuTop = dedupe([{ label: props.allLabel ?? 'Home', href: props.homeHref }, ...nav], hrefKey, menuSeen);
  const menuSections: MenuSection[] = [];
  for (const s of sections) {
    const items = dedupe(s.items, hrefKey, menuSeen);
    if (items.length > 0) menuSections.push({ label: s.label, items });
  }
  const menuTools = dedupe(tools, hrefKey, menuSeen);
  if (menuTools.length > 0) menuSections.push({ label: toolsLabel, items: menuTools });

  const palette = dedupe<PaletteItem>(
    [
      ...menuTop.map((item) => ({ ...item, group: 'Pages' })),
      ...tools.map((item) => ({ ...item, group: toolsLabel })),
      ...sections.flatMap((s) => s.items.map((item) => ({ ...item, group: s.label ?? 'Pages' }))),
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

export function footerColumns(props: FooterProps, legal: readonly NavItem[] = LEGAL_LINKS): FooterColumn[] {
  const more = dedupe([{ label: 'Oriz home', href: 'https://oriz.in/' }, ...(props.more ?? []).map(fixLabel)], hrefKey);
  return [
    { title: props.sectionTitle ?? 'Links', items: (props.links ?? []).map(fixLabel) },
    { title: props.toolsTitle ?? 'Tools', items: (props.tools ?? []).map(fixLabel) },
    { title: 'More', items: more },
    { title: 'Legal', items: [...legal] },
  ].filter((c) => c.items.length > 0);
}
