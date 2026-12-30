'use client';

// React twin of src/astro/Header.astro: same HTML and classes. For Next.js and Vite/React sites.
import { ChevronDownIcon, MenuIcon, MonitorIcon, MoonIcon, SearchIcon, SunIcon } from 'lucide-react';
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { initShellMenus } from '@chirag127/oriz-browser';
import { header as c, join } from '@chirag127/oriz-core/classes';
import { type HeaderProps, headerModel, isCurrentPath, type HeaderNavLink, withPathPrefix } from '@chirag127/oriz-core';
import { navItems, type OrizLinkComponent, ShellLink } from './link.js';
import type { PagefindLoader } from '@chirag127/oriz-search';

// The Ctrl+K palette (cmdk and the dialog) loads in its own chunk after mount, so it does not count against the page JS.
const OrizCommandPalette = lazy(() =>
  import('@chirag127/oriz-search').then((m) => ({ default: m.OrizCommandPalette })),
);

export type OrizHeaderProps = HeaderProps & {
  brandIcon?: ReactNode;
  search?: boolean | { bundlePath?: string; loadPagefind?: PagefindLoader; placeholder?: string; onNavigate?: (url: string) => void };
  /** Extra buttons before the search button (the Astro "actions" slot). */
  actions?: ReactNode;
  /** Router link for root-relative links (Next.js: next/link). Default: a plain <a>. */
  linkComponent?: OrizLinkComponent;
};

export function OrizHeader(props: OrizHeaderProps) {
  const { homeHref, navLabel = 'Sections', searchLabel = 'Search', actions, linkComponent } = props;
  const [mounted, setMounted] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchOpenRef = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const changeSearchOpen = (open: boolean) => {
    searchOpenRef.current = open;
    setSearchOpen(open);
  };
  const searchEnabled = props.search !== false;
  useEffect(() => {
    if (!searchEnabled) {
      changeSearchOpen(false);
      return;
    }
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!searchOpenRef.current) {
          returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }
        changeSearchOpen(!searchOpenRef.current);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && event.key === 'Escape' && searchOpenRef.current) {
        // Also cancel an opening intent while the lazy dialog has not mounted yet.
        event.preventDefault();
        changeSearchOpen(false);
      }
    };
    const click = (event: MouseEvent) => {
      const opener = (event.target as Element | null)?.closest?.<HTMLElement>('[data-oriz-palette-open]');
      if (opener && !searchOpenRef.current) {
        returnFocus.current = opener;
        changeSearchOpen(true);
      }
    };
    // Own the shortcut before cmdk's bubbling Ctrl+K previous-item handler consumes it.
    document.addEventListener('keydown', key, true);
    document.addEventListener('keydown', escape);
    document.addEventListener('click', click);
    return () => {
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('keydown', escape);
      document.removeEventListener('click', click);
    };
  }, [searchEnabled]);
  const [path, setPath] = useState<string | undefined>(props.currentPath);
  useEffect(() => {
    setMounted(true);
    if (props.currentPath === undefined) setPath(window.location.pathname);
    return initShellMenus();
  }, [props.currentPath]);
  const raw = props.currentPath ?? path;
  const current = raw === undefined ? undefined : withPathPrefix(raw, props.pathPrefix);
  const m = headerModel(props, current);
  const on = (href: string) => isCurrentPath(href, current);
  const hasNav = m.nav.length > 0;
  const link = (item: HeaderNavLink, base: string, active: string, description = false) => (
    <li key={item.href}>
      <ShellLink
        as={linkComponent}
        href={item.href}
        aria-current={on(item.href) ? 'page' : undefined}
        className={join(base, on(item.href) && active)}
      >
        {description ? (
          <span className={c.itemBody}>
            <span>{item.label}</span>
            {item.description && <span className={c.itemDescription}>{item.description}</span>}
          </span>
        ) : item.label}
      </ShellLink>
    </li>
  );
  const menu = { item: c.menuItem, current: c.menuItemCurrent, childList: c.menuChildList };

  return (
    <header data-oriz-header="" className={c.root}>
      <div className={c.bar}>
        <ShellLink as={linkComponent} href={homeHref} className={c.brand}>
          <span data-oriz-logo="" className={c.logo} aria-hidden="true">
            {props.brandIcon ?? props.name.slice(0, 1)}
          </span>
          <span>{props.name}</span>
          {props.section && <span className={c.section}>{props.section}</span>}
        </ShellLink>
        {hasNav && (
          <nav aria-label={navLabel} className={c.nav}>
            <ul className={c.navList}>
              {m.nav.map((item) => 'items' in item ? (
                <li key={item.label}>
                  <details data-oriz-menu="" data-oriz-nav-group="" className={c.menuRoot}>
                    <summary data-oriz-current={item.current ? 'true' : undefined} className={join(c.navItem, item.current && c.groupCurrent)}>
                      {item.label}
                      {item.current && <span className="sr-only"> (current section)</span>}
                      <ChevronDownIcon className={c.navChevron} aria-hidden="true" />
                    </summary>
                    <ul className={c.dropdown}>{item.items.map((item) => link(item, c.menuItem, c.menuItemCurrent, true))}</ul>
                  </details>
                </li>
              ) : link(item, c.navItem, c.navItemCurrent))}
            </ul>
          </nav>
        )}
        <div className={c.actions}>
          {actions}
          {props.search !== false && <button type="button" data-oriz-palette-open="" className={c.search} aria-keyshortcuts="Control+K Meta+K">
            <SearchIcon aria-hidden="true" />
            <span className={c.searchLabel}>{searchLabel}</span>
            <kbd className={c.kbd}>Ctrl K</kbd>
          </button>}
          <details data-oriz-menu="" className={c.menuRoot}>
            <summary className={c.iconButton} aria-label="Theme" title="Theme">
              <SunIcon className={c.sun} aria-hidden="true" />
              <MoonIcon className={c.moon} aria-hidden="true" />
            </summary>
            {/* biome-ignore lint/a11y/useSemanticElements: same markup as Header.astro; a fieldset would add a border and legend. */}
            <div role="group" aria-label="Theme" className={c.themeMenu}>
              <button type="button" className={c.menuItem} data-theme-choice="light" aria-pressed="false">
                <SunIcon aria-hidden="true" />
                Light
              </button>
              <button type="button" className={c.menuItem} data-theme-choice="dark" aria-pressed="false">
                <MoonIcon aria-hidden="true" />
                Dark
              </button>
              <button type="button" className={c.menuItem} data-theme-choice="system" aria-pressed="false">
                <MonitorIcon aria-hidden="true" />
                System
              </button>
            </div>
          </details>
          <details data-oriz-menu="" className={c.phoneMenuRoot}>
            <summary className={c.iconButton} aria-label="Open menu" title="Menu">
              <MenuIcon aria-hidden="true" />
            </summary>
            <nav aria-label={`${navLabel} (menu)`} className={c.phoneMenu}>
              {m.menuTop.length > 0 && (
                <ul className={c.menuList}>{navItems(m.menuTop, current, menu, linkComponent)}</ul>
              )}
              {m.menuSections.map((s) =>
                s.collapsible ? (
                  <details key={s.label ?? 'items'} data-oriz-menu="" data-oriz-nav-group={s.current !== undefined ? '' : undefined} className={c.menuDetails} open={s.open}>
                    <summary data-oriz-current={s.current ? 'true' : undefined} className={join(c.menuSummary, s.current && c.groupCurrent)}>
                      {s.label}
                      {s.current && <span className="sr-only"> (current section)</span>}
                      <ChevronDownIcon className={c.menuChevron} aria-hidden="true" />
                    </summary>
                    <ul className={c.menuList}>{navItems(s.items, current, menu, linkComponent)}</ul>
                  </details>
                ) : (
                  <div key={s.label ?? 'items'}>
                    {s.label && <p className={c.menuHeading}>{s.label}</p>}
                    <ul className={c.menuList}>{navItems(s.items, current, menu, linkComponent)}</ul>
                  </div>
                ),
              )}
            </nav>
          </details>
        </div>
      </div>
      <span data-oriz-theme-status="" className="sr-only" role="status" aria-live="polite" aria-atomic="true" />
      {/* The palette mounts on the client only, like the Astro client:idle island. */}
      {mounted && props.search !== false && (
        <Suspense fallback={null}>
          <OrizCommandPalette items={m.palette} {...(typeof props.search === 'object' ? props.search : {})} open={searchOpen} onOpenChange={changeSearchOpen} returnFocusTarget={returnFocus.current} />
        </Suspense>
      )}
    </header>
  );
}
