// Every Tailwind class of the Oriz shell parts lives in this file. The Astro parts (src/astro/*.astro) and the
// React parts (src/shell/*.tsx) both read it, so they render the same classes.
//
// The package ships this file as source, so a site whose CSS has
// `@source "../../node_modules/@chirag127/oriz-shell/src";` generates every class below.
//
// Owner rules (2026-12-20): nav items are plain ghost buttons, no border, rounded-md corners, current page
// bg-muted. No pills: no rounded-full and no outline on nav items. The radius is a fixed 0.5rem (the shadcn
// rounded-md value at the default --radius), so a site that changes --radius cannot turn them into pills.

/** Fixed rounded-md: 0.5rem, independent of the site --radius. */
const radius = 'rounded-[0.5rem]';
const focus = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

export const header = {
  root: 'border-b bg-background',
  bar: 'flex h-14 items-center gap-3 px-4 sm:px-6',
  brand: `flex min-h-11 items-center gap-2 font-semibold ${radius} ${focus} md:min-h-9`,
  logo: `grid size-7 place-items-center ${radius} bg-primary text-sm font-bold text-primary-foreground`,
  section: 'font-normal text-muted-foreground',
  nav: 'ml-4 hidden md:block',
  navList: 'flex items-center gap-1',
  actions: 'ml-auto flex items-center gap-1',
  /** Ghost nav item. No border, no pill, same height as the search and theme buttons (h-9). */
  navItem: `inline-flex h-9 shrink-0 cursor-pointer list-none items-center gap-1.5 border-0 bg-transparent px-3 text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:bg-muted ${radius} ${focus} [&::-webkit-details-marker]:hidden [&_svg]:size-4 [&_svg]:shrink-0`,
  navItemCurrent: 'bg-muted aria-[current=page]:bg-muted',
  /** One search button: outline, rounded-md, h-9 on desktop, 44px on phones. */
  search: `inline-flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 border border-border bg-background px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground md:h-9 md:min-w-9 dark:border-input dark:bg-input/30 ${radius} ${focus} [&_svg]:size-4 [&_svg]:shrink-0`,
  searchLabel: 'sr-only sm:not-sr-only',
  kbd: 'hidden rounded-[0.25rem] border px-1.5 font-mono text-xs sm:inline',
  /** Theme and phone-menu icon buttons: ghost, same height as the search button. */
  iconButton: `inline-grid size-11 shrink-0 cursor-pointer list-none place-items-center border-0 bg-transparent text-foreground transition-colors hover:bg-muted md:size-9 ${radius} ${focus} [&::-webkit-details-marker]:hidden [&_svg]:size-4`,
  sun: 'hidden dark:block',
  moon: 'block dark:hidden',
  menuRoot: 'relative',
  phoneMenuRoot: 'relative md:hidden',
  dropdown:
    'absolute left-0 z-50 mt-2 grid max-h-[70svh] w-64 gap-1 overflow-y-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-md',
  themeMenu:
    'absolute right-0 z-50 mt-2 grid w-40 gap-1 rounded-lg border bg-popover p-2 text-popover-foreground shadow-md',
  phoneMenu:
    'absolute right-0 z-50 mt-2 max-h-[75svh] w-72 overflow-y-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-md',
  menuList: 'grid gap-1',
  menuItem: `flex min-h-11 w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3 py-2 text-left text-sm text-popover-foreground hover:bg-muted md:min-h-9 ${radius} ${focus} [&_svg]:size-4 [&_svg]:shrink-0`,
  menuItemCurrent: 'bg-muted font-medium aria-[current=page]:bg-muted',
  menuHeading: 'px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground',
  /** Phone menu: a collapsible sidebar group (<details>). */
  menuDetails: 'group/menu',
  menuSummary: `mt-2 flex min-h-11 w-full cursor-pointer list-none items-center justify-between px-3 text-xs font-medium text-muted-foreground hover:bg-muted md:min-h-9 ${radius} ${focus} [&::-webkit-details-marker]:hidden`,
  menuChevron: 'size-4 shrink-0 transition-transform group-open/menu:rotate-180',
  /** Phone menu: child items of a sidebar item, one level deeper. */
  menuChildList: 'ml-3 grid gap-1 border-l pl-2',
} as const;

export const sidebar = {
  /** Full-height plain list down the left edge, as on oriz.in home. Not sticky. */
  root: 'hidden w-56 shrink-0 border-r p-3 md:block',
  list: 'grid gap-1',
  item: `flex min-h-9 w-full items-center px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-muted ${radius} ${focus}`,
  itemCurrent: 'bg-muted font-medium',
  group: 'mt-4 first:mt-0',
  heading: 'px-3 pb-1 text-xs font-medium text-muted-foreground',
  summary: `flex min-h-9 w-full cursor-pointer list-none items-center justify-between px-3 text-xs font-medium text-muted-foreground hover:bg-muted ${radius} ${focus} [&::-webkit-details-marker]:hidden`,
  chevron: 'size-4 shrink-0 transition-transform group-open/side:rotate-180',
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
  item: '-ml-px block border-l-2 border-transparent py-1 pl-3 text-muted-foreground transition-colors hover:border-border hover:text-foreground',
  depth3: 'pl-6',
  depth4: 'pl-9',
} as const;

export const card = {
  grid: 'grid gap-4',
  cols2: 'sm:grid-cols-2',
  cols3: 'sm:grid-cols-2 lg:grid-cols-3',
  cols4: 'sm:grid-cols-2 xl:grid-cols-4',
  /** Default shadcn card look: rounded-xl, border, hover bg-muted/50. */
  link: `group/card flex h-full items-start gap-3 rounded-xl border bg-card p-4 text-card-foreground transition-colors hover:bg-muted/50 ${focus}`,
  icon: `grid size-9 shrink-0 place-items-center ${radius} bg-muted text-foreground [&_svg]:size-4`,
  body: 'min-w-0 flex-1',
  titleRow: 'flex flex-wrap items-center gap-2',
  title: 'font-medium leading-snug',
  badge:
    'inline-flex h-5 items-center rounded-[0.375rem] bg-secondary px-1.5 text-xs font-medium text-secondary-foreground',
  description: 'mt-1 block text-sm text-muted-foreground',
  arrow: 'mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover/card:translate-x-0.5',
  /** External-link icon after the title (the link opens in a new tab). */
  external: 'size-3.5 shrink-0 text-muted-foreground',
  srOnly: 'sr-only',
  /** A non-link card with the same shadcn look (ToolPage "How to" steps). */
  panel: 'rounded-xl border bg-card p-4 text-card-foreground',
} as const;

export const breadcrumbs = {
  root: 'mb-4',
  list: 'flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground',
  item: 'inline-flex items-center gap-1.5',
  separator: 'size-3.5',
  current: 'font-medium text-foreground',
  link: 'hover:text-foreground hover:underline',
} as const;

export const footer = {
  root: 'mt-16 border-t',
  grid: 'grid gap-8 px-4 py-10 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-4 xl:grid-cols-5',
  about: 'space-y-2',
  name: 'font-semibold',
  blurb: 'text-muted-foreground',
  title: 'mb-2 font-semibold',
  list: 'grid gap-1',
  link: `inline-flex min-h-8 items-center text-muted-foreground hover:text-foreground hover:underline ${radius} ${focus}`,
  bottom: 'border-t px-4 py-4 text-center text-xs text-muted-foreground sm:px-6',
  bottomLink: 'underline underline-offset-4 hover:text-foreground',
} as const;

/** Page frame: header, then a row with the optional sidebar and main, then the footer. Same widths everywhere. */
export const frame = {
  body: 'flex min-h-svh flex-col antialiased',
  skip: 'sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground',
  row: 'flex w-full flex-1',
  main: 'w-full min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8',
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
