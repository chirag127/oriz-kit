'use client';

// React twin of src/astro/Header.astro: same HTML and classes. For Next.js and Vite/React sites.
import { ChevronDownIcon, MenuIcon, MonitorIcon, MoonIcon, SearchIcon, SunIcon } from 'lucide-react';
import { lazy, type ReactNode, Suspense, useEffect, useState } from 'react';
import { initShellMenus } from '../client.js';
import { header as c, join } from '../shell/classes.js';
import { type HeaderProps, headerModel, isCurrentPath } from '../shell/model.js';

// The Ctrl+K palette (cmdk and the dialog) loads in its own chunk after mount, so it does not count against the page JS.
const OrizCommandPalette = lazy(() =>
  import('../ui/command-palette.js').then((m) => ({ default: m.OrizCommandPalette })),
);

export type OrizHeaderProps = HeaderProps & {
  /** Extra buttons before the search button (the Astro "actions" slot). */
  actions?: ReactNode;
};

export function OrizHeader(props: OrizHeaderProps) {
  const { homeHref, navLabel = 'Sections', searchLabel = 'Search', actions } = props;
  const [mounted, setMounted] = useState(false);
  const [path, setPath] = useState<string | undefined>(props.currentPath);
  useEffect(() => {
    setMounted(true);
    if (props.currentPath === undefined) setPath(window.location.pathname);
    return initShellMenus();
  }, [props.currentPath]);
  const current = props.currentPath ?? path;
  const m = headerModel(props, current);
  const on = (href: string) => isCurrentPath(href, current);
  const hasNav = m.nav.length > 0 || m.tools.length > 0;
  const link = (item: { label: string; href: string }, base: string, active: string) => (
    <li key={item.href}>
      <a
        href={item.href}
        aria-current={on(item.href) ? 'page' : undefined}
        className={join(base, on(item.href) && active)}
      >
        {item.label}
      </a>
    </li>
  );

  return (
    <header data-oriz-header="" className={c.root}>
      <div className={c.bar}>
        <a href={homeHref} className={c.brand}>
          <span data-oriz-logo="" className={c.logo} aria-hidden="true">
            O
          </span>
          <span>Oriz</span>
          {m.sectionLabel && <span className={c.section}>{m.sectionLabel}</span>}
        </a>
        {hasNav && (
          <nav aria-label={navLabel} className={c.nav}>
            <ul className={c.navList}>
              {m.nav.map((item) => link(item, c.navItem, c.navItemCurrent))}
              {m.tools.length > 0 && (
                <li>
                  <details data-oriz-menu="" className={c.menuRoot}>
                    <summary className={c.navItem}>
                      {m.toolsLabel}
                      <ChevronDownIcon aria-hidden="true" />
                    </summary>
                    <ul className={c.dropdown}>{m.tools.map((t) => link(t, c.menuItem, c.menuItemCurrent))}</ul>
                  </details>
                </li>
              )}
            </ul>
          </nav>
        )}
        <div className={c.actions}>
          {actions}
          <button type="button" data-oriz-palette-open="" className={c.search} aria-keyshortcuts="Control+K Meta+K">
            <SearchIcon aria-hidden="true" />
            <span className={c.searchLabel}>{searchLabel}</span>
            <kbd className={c.kbd}>Ctrl K</kbd>
          </button>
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
              <ul className={c.menuList}>{m.menuTop.map((item) => link(item, c.menuItem, c.menuItemCurrent))}</ul>
              {m.menuSections.map((s) => (
                <div key={s.label ?? 'items'}>
                  {s.label && <p className={c.menuHeading}>{s.label}</p>}
                  <ul className={c.menuList}>{s.items.map((item) => link(item, c.menuItem, c.menuItemCurrent))}</ul>
                </div>
              ))}
            </nav>
          </details>
        </div>
      </div>
      {/* The palette mounts on the client only, like the Astro client:idle island. */}
      {mounted && (
        <Suspense fallback={null}>
          <OrizCommandPalette items={m.palette} />
        </Suspense>
      )}
    </header>
  );
}
