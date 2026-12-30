// Shared Tailwind classes for the Oriz Astro and React renderers.
// Import `@chirag127/oriz-core/sources.css` to scan this package's compiled classes
// without depending on a renderer's installation path.
//
// Owner rules (2026-12-20): nav items are plain ghost buttons, no border, rounded-md corners, current page
// bg-muted. No pills: no rounded-full and no outline on nav items. The radius is a fixed 0.5rem (the shadcn
// rounded-md value at the default --radius), so a site that changes --radius cannot turn them into pills.

import type { LinkCardTone } from './model.js';

/** Fixed rounded-md: 0.5rem, independent of the site --radius. */
const radius = 'rounded-[0.5rem]';
const focus =
  'outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-offset-2 forced-colors:focus-visible:outline-[Highlight] motion-reduce:transition-none';

export const header = {
  root: 'border-b bg-background',
  bar: 'flex min-h-16 items-center gap-3 px-4 py-2 sm:gap-4 sm:px-6 lg:px-8',
  brand: `flex min-h-11 min-w-0 items-center gap-2 font-semibold ${radius} ${focus} md:min-h-9`,
  logo: `grid size-7 shrink-0 place-items-center ${radius} bg-primary text-sm font-bold text-primary-foreground`,
  section: 'truncate font-normal text-muted-foreground',
  nav: 'ml-6 hidden min-w-0 lg:block',
  navList: 'flex flex-wrap items-center gap-x-1 gap-y-2',
  actions: 'ml-auto flex shrink-0 items-center gap-1',
  /** Ghost nav item. No border, no pill, same height as the search and theme buttons (h-9). */
  navItem: `inline-flex h-9 shrink-0 cursor-pointer touch-manipulation list-none items-center gap-1.5 border-0 bg-transparent px-3 text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:bg-muted pointer-coarse:min-h-11 ${radius} ${focus} [&::-webkit-details-marker]:hidden [&_svg]:size-4 [&_svg]:shrink-0`,
  navItemCurrent: 'bg-muted font-semibold aria-[current=page]:bg-muted aria-[current=page]:text-primary',
  groupCurrent: 'font-semibold data-[oriz-current=true]:bg-muted data-[oriz-current=true]:text-primary',
  navChevron: 'transition-transform group-open/nav:rotate-180 motion-reduce:transition-none',
  /** One search button: outline, rounded-md, h-9 on desktop, 44px on phones. */
  search: `inline-flex h-11 min-w-11 shrink-0 cursor-pointer touch-manipulation items-center justify-center gap-2 border border-border/70 bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:h-9 md:min-w-9 pointer-coarse:min-h-11 pointer-coarse:min-w-11 ${radius} ${focus} [&_svg]:size-4 [&_svg]:shrink-0`,
  searchLabel: 'sr-only sm:not-sr-only',
  kbd: 'hidden rounded-[0.25rem] border px-1.5 font-mono text-xs sm:inline',
  /** Theme and phone-menu icon buttons: ghost, same height as the search button. */
  iconButton: `inline-grid size-11 shrink-0 cursor-pointer touch-manipulation list-none place-items-center border-0 bg-transparent text-foreground transition-colors hover:bg-muted md:size-9 pointer-coarse:min-h-11 pointer-coarse:min-w-11 ${radius} ${focus} [&::-webkit-details-marker]:hidden [&_svg]:size-4`,
  sun: 'hidden dark:block',
  moon: 'block dark:hidden',
  menuRoot: 'group/nav relative',
  phoneMenuRoot: 'relative lg:hidden',
  dropdown:
    'absolute left-0 z-50 mt-3 grid max-h-[70svh] w-88 max-w-[calc(100vw-2rem)] gap-1.5 overflow-y-auto overscroll-contain rounded-lg border bg-popover p-3 text-popover-foreground shadow-md',
  themeMenu:
    'absolute right-0 z-50 mt-3 grid w-44 gap-1 rounded-lg border bg-popover p-3 text-popover-foreground shadow-md',
  phoneMenu:
    'absolute right-0 z-50 mt-3 max-h-[75svh] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-lg border bg-popover p-3 text-popover-foreground shadow-md',
  menuList: 'grid gap-1',
  menuItem: `flex min-h-11 w-full cursor-pointer touch-manipulation items-center gap-2 border-0 bg-transparent px-3 py-2 text-left text-sm text-popover-foreground hover:bg-muted ${radius} ${focus} [&_svg]:size-4 [&_svg]:shrink-0`,
  itemBody: 'grid min-w-0 gap-1 leading-snug [overflow-wrap:anywhere]',
  itemDescription: 'text-xs leading-relaxed text-muted-foreground',
  menuItemCurrent: 'bg-muted font-semibold aria-[current=page]:bg-muted aria-[current=page]:text-primary',
  menuHeading: 'px-3 pt-4 pb-2 text-xs font-semibold tracking-wide text-muted-foreground',
  /** Phone menu: a collapsible sidebar group (<details>). */
  menuDetails: 'group/menu',
  menuSummary: `mt-2 flex min-h-11 w-full cursor-pointer touch-manipulation list-none items-center justify-between gap-2 px-3 text-sm font-medium text-muted-foreground hover:bg-muted [overflow-wrap:anywhere] ${radius} ${focus} [&::-webkit-details-marker]:hidden`,
  menuChevron: 'size-4 shrink-0 transition-transform group-open/menu:rotate-180 motion-reduce:transition-none',
  /** Phone menu: child items of a sidebar item, one level deeper. */
  menuChildList: 'ml-3 grid gap-1 border-l pl-2',
} as const;

export const sidebar = {
  /** Full-height plain list down the left edge, as on oriz.in home. Not sticky. */
  root: 'hidden w-56 shrink-0 border-r px-3 py-6 md:block',
  list: 'grid gap-1',
  item: `flex min-h-10 w-full touch-manipulation items-center px-3 py-2 text-sm leading-snug text-foreground transition-colors hover:bg-muted pointer-coarse:min-h-11 [overflow-wrap:anywhere] ${radius} ${focus}`,
  itemCurrent: 'bg-muted font-semibold aria-[current=page]:bg-muted aria-[current=page]:text-primary',
  group: 'mt-6 first:mt-0',
  heading: 'px-3 pb-2 text-xs font-semibold tracking-wide text-muted-foreground',
  summary: `flex min-h-10 w-full cursor-pointer touch-manipulation list-none items-center justify-between gap-2 px-3 py-2 text-xs font-semibold tracking-wide text-muted-foreground hover:bg-muted pointer-coarse:min-h-11 [overflow-wrap:anywhere] ${radius} ${focus} [&::-webkit-details-marker]:hidden`,
  chevron: 'size-4 shrink-0 transition-transform group-open/side:rotate-180 motion-reduce:transition-none',
  details: 'group/side',
  groupList: 'mt-1 grid gap-1',
  /** Child items of a sidebar item, one level deeper. */
  childList: 'mt-1 ml-3 grid gap-1 border-l pl-2',
} as const;

export const toc = {
  /** Hidden below lg. Not sticky. */
  root: 'hidden text-sm lg:block',
  title: 'mb-2 font-medium',
  list: 'grid gap-1 border-l',
  item: `-ml-px block border-l-2 border-transparent py-1 pl-3 text-muted-foreground transition-colors hover:border-border hover:text-foreground [overflow-wrap:anywhere] ${focus}`,
  depth3: 'pl-6',
  depth4: 'pl-9',
} as const;

export const card = {
  grid: 'grid min-w-0 gap-4 [&>li]:min-w-0',
  cols2: 'sm:grid-cols-2',
  cols3: 'sm:grid-cols-2 lg:grid-cols-3',
  cols4: 'sm:grid-cols-2 xl:grid-cols-4',
  /** Semantic accents with a full-contrast keyboard ring and a forced-colors outline. */
  link: 'group/card flex h-full items-start gap-4 rounded-xl border bg-card p-5 text-card-foreground transition-colors hover:border-primary hover:bg-muted/50 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-offset-2 forced-colors:focus-visible:outline-[Highlight] motion-reduce:transition-none',
  icon: `grid size-9 shrink-0 place-items-center ${radius} bg-accent text-accent-foreground [&_svg]:size-4`,
  body: 'min-w-0 flex-1 [overflow-wrap:anywhere]',
  titleRow: 'flex flex-wrap items-center gap-2',
  title: 'font-semibold leading-snug text-balance',
  badge:
    'inline-flex h-5 items-center rounded-[0.375rem] bg-secondary px-1.5 text-xs font-medium text-secondary-foreground',
  description: 'mt-2 block text-sm leading-relaxed text-pretty text-muted-foreground',
  arrow:
    'mt-0.5 size-4 shrink-0 text-primary transition-transform motion-safe:group-hover/card:translate-x-0.5 motion-reduce:transition-none',
  /** External-link icon after the title (the link opens in a new tab). */
  external: 'size-3.5 shrink-0 text-primary',
  srOnly: 'sr-only',
  /** A non-link card with the same shadcn look (ToolPage "How to" steps). */
  panel: 'rounded-xl border bg-card p-5 text-card-foreground',
} as const;

const cardTones: Record<LinkCardTone, string> = {
  violet: 'oriz-card-tone oriz-tone-violet',
  blue: 'oriz-card-tone oriz-tone-blue',
  emerald: 'oriz-card-tone oriz-tone-emerald',
  amber: 'oriz-card-tone oriz-tone-amber',
  rose: 'oriz-card-tone oriz-tone-rose',
};

/** No tone means exactly the original card classes. */
export function linkCardClass(tone?: LinkCardTone): string {
  return tone ? `${card.link} ${cardTones[tone]}` : card.link;
}

export const landing = {
  hero: 'oriz-landing-hero',
  heroWithSummary: 'oriz-landing-hero-with-summary',
  directory: 'oriz-landing-hero-directory',
  copy: 'oriz-landing-copy',
  panels: 'oriz-landing-panels',
  eyebrow: 'oriz-landing-eyebrow',
  title: 'oriz-landing-title',
  titleAccent: 'oriz-landing-title-accent',
  description: 'oriz-landing-description',
  actions: 'oriz-landing-actions',
  action: 'oriz-landing-action',
  primary: 'oriz-landing-action-primary',
  secondary: 'oriz-landing-action-secondary',
  textLink: 'oriz-landing-text-link',
  externalIcon: 'oriz-landing-external-icon',
  section: 'oriz-landing-section',
  mutedSection: 'oriz-landing-section-muted',
  disclosure: 'oriz-landing-disclosure',
  list: 'oriz-landing-list',
} as const;

export const taskPanel = {
  root: 'oriz-task-panel',
  title: 'oriz-task-panel-title',
  list: 'oriz-task-panel-list',
  link: 'oriz-task-panel-row',
  icon: 'oriz-task-panel-icon',
  body: 'oriz-task-panel-body',
  itemTitle: 'oriz-task-panel-item-title',
  description: 'oriz-task-panel-description',
  arrow: 'oriz-task-panel-arrow',
  footer: 'oriz-task-panel-footer',
} as const;

export function taskLinkClass(tone?: LinkCardTone): string {
  return tone ? `${taskPanel.link} oriz-tone-${tone}` : taskPanel.link;
}

export const sectionHeading = {
  root: 'oriz-section-heading',
  copy: 'oriz-section-heading-copy',
  title: 'oriz-section-heading-title',
  description: 'oriz-section-heading-description',
} as const;

export const statPanel = {
  root: 'oriz-stat-panel',
  list: 'oriz-stat-panel-list',
  stat: 'oriz-stat-panel-stat',
  label: 'oriz-stat-panel-label',
  value: 'oriz-stat-panel-value',
  description: 'oriz-stat-panel-description',
  link: 'oriz-stat-panel-link',
} as const;

export const breadcrumbs = {
  root: 'mb-4',
  list: 'flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground',
  item: 'inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]',
  separator: 'size-3.5',
  current: 'font-medium text-foreground',
  link: `hover:text-foreground hover:underline ${radius} ${focus}`,
} as const;

export const footer = {
  root: 'mt-16 border-t bg-muted/40',
  grid: 'mx-auto grid w-full max-w-7xl grid-cols-2 gap-x-6 gap-y-8 px-4 py-12 text-sm sm:gap-x-10 sm:px-6 lg:grid-cols-4 lg:px-8 xl:grid-cols-5 [&>nav]:min-w-0',
  about: 'col-span-2 min-w-0 space-y-2 [overflow-wrap:anywhere] sm:col-span-1',
  name: 'font-semibold',
  blurb: 'leading-relaxed text-pretty text-muted-foreground',
  title: 'mb-3 text-xs font-semibold tracking-wide text-foreground [overflow-wrap:anywhere]',
  list: 'grid gap-1',
  link: `inline-flex min-h-11 max-w-full items-center py-1 leading-relaxed text-muted-foreground hover:text-foreground hover:underline md:min-h-8 pointer-coarse:min-h-11 [overflow-wrap:anywhere] ${radius} ${focus}`,
  bottom: 'mx-auto w-full max-w-7xl border-t px-4 py-5 text-left text-xs leading-relaxed text-muted-foreground sm:px-6 lg:px-8 [overflow-wrap:anywhere]',
  bottomLink: `underline underline-offset-4 hover:text-foreground ${radius} ${focus}`,
} as const;

/** Page frame: header, then a row with the optional sidebar and main, then the footer. Same widths everywhere. */
export const frame = {
  body: 'flex min-h-svh flex-col antialiased',
  skip: 'sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground',
  row: 'flex w-full flex-1',
  main: 'w-full min-w-0 flex-1 px-4 py-8 outline-none sm:px-6 lg:px-8 lg:py-10',
  /** Content width without a table of contents. */
  inner: 'mx-auto w-full max-w-7xl',
  /** Content plus the right "On this page" column (lg and up). */
  withToc: 'mx-auto grid w-full max-w-7xl gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]',
  content: 'min-w-0',
  /** Right column. The Toc inside it is hidden below lg. Not sticky. */
  tocColumn: 'min-w-0',
} as const;

export function cardGridClass(cols: 2 | 3 | 4 = 3): string {
  const c = cols === 2 ? card.cols2 : cols === 4 ? card.cols4 : card.cols3;
  return `${card.grid} ${c}`;
}

export function tocItemClass(depth = 2): string {
  return depth >= 4 ? `${toc.item} ${toc.depth4}` : depth === 3 ? `${toc.item} ${toc.depth3}` : toc.item;
}

export const join = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(' ');
