'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import * as React from 'react';
import { useIsMobile } from '../hooks/use-mobile.js';
import { useSidebarRail } from '../hooks/use-sidebar-rail.js';
import { cn } from '../lib/utils.js';
import type { LinkComponent } from '../link.js';
import { type Crumb, hasNavLinks, type NavItem, ORIZ_SECTIONS, ORIZ_SETTINGS_HREF, type SiteNav } from '../nav.js';
import type { PagefindModule } from '../search/pagefind.js';
import { Button } from '../ui/button.js';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '../ui/sheet.js';
import { LabelTooltip } from './label-tooltip.js';
import { SearchPalette } from './search-palette.js';
import { SidebarNav } from './sidebar-nav.js';
import { SiteBreadcrumbs } from './site-breadcrumbs.js';
import { SiteFooter, type SiteFooterProps } from './site-footer.js';
import { type SiteBrand, SiteHeader } from './site-header.js';

export type ContentWidth = 'default' | 'prose' | 'full';

const CONTENT_WIDTH_CLASS: Record<ContentWidth, string> = {
  default: 'max-w-5xl',
  prose: 'max-w-3xl',
  full: 'max-w-none',
};

export interface SiteSearchConfig {
  enabled?: boolean;
  bundlePath?: string;
  loadPagefind?: () => Promise<PagefindModule>;
  placeholder?: string;
  label?: string;
  maxResults?: number;
  debounceMs?: number;
  onNavigate?: (url: string) => void;
}

export interface SiteShellProps {
  /** Logo and site name at the left of the header. */
  brand: SiteBrand;
  /** The current app's local navigation, shown in the left sidebar from 1024px and in the phone drawer. */
  nav?: SiteNav;
  /** Global sections in the header (default `ORIZ_SECTIONS`: Tools, Blog, Data, Cards, Help). Pass `[]` to hide. */
  sections?: readonly NavItem[];
  /** Gear button target next to the theme toggle (default `ORIZ_SETTINGS_HREF`, the AI and account settings). `false` hides it. */
  settingsHref?: string | false;
  /** Extra controls in the header before the settings gear and the theme toggle. */
  headerActions?: React.ReactNode;
  /** Content above the sidebar nav (desktop sidebar and phone drawer). */
  sidebarHeader?: React.ReactNode;
  /** Content below the sidebar nav (desktop sidebar and phone drawer). */
  sidebarFooter?: React.ReactNode;
  /** Allow collapsing the desktop sidebar to an icon rail (default `true`). */
  collapsible?: boolean;
  /** Initial desktop sidebar state before `localStorage` is read on mount (default `false`, expanded). */
  defaultSidebarCollapsed?: boolean;
  /** Current page pathname (e.g. from `usePathname()`). */
  currentPath?: string;
  /** Breadcrumb trail rendered above the main content. */
  breadcrumbs?: readonly Crumb[];
  /** Footer configuration. Omit to skip the footer. */
  footer?: Omit<SiteFooterProps, 'linkComponent'>;
  /** Pagefind Ctrl+K search configuration. Enabled by default. */
  search?: SiteSearchConfig | false;
  /** Content container width: `'default'` (`max-w-5xl`, 1024px), `'prose'` (`max-w-3xl`), or `'full'`. */
  contentWidth?: ContentWidth;
  showThemeToggle?: boolean;
  /** Custom link component (pass `next/link` in Next.js apps). */
  linkComponent?: LinkComponent;
  mainClassName?: string;
  children: React.ReactNode;
}

function collectFallbackItems(nav: SiteNav | undefined, sections: readonly NavItem[]): NavItem[] {
  const seen = new Set<string>();
  const out: NavItem[] = [];
  const push = (item: NavItem) => {
    if (seen.has(item.href)) return;
    seen.add(item.href);
    out.push(item);
  };
  for (const item of nav?.items ?? []) push(item);
  for (const group of nav?.groups ?? []) {
    for (const item of group.items) push(item);
    if (group.hub) push(group.hub);
  }
  for (const item of nav?.bottomItems ?? []) push(item);
  for (const item of sections) push(item);
  return out;
}

/**
 * Site shell: a full-width header with the global sections, a collapsible left sidebar with the current app's grouped
 * navigation (a drawer on phones), breadcrumbs, a centered content column and a footer.
 * Nothing is sticky or fixed: the header and the sidebar scroll away with the page.
 */
export function SiteShell({
  brand,
  nav,
  sections = ORIZ_SECTIONS,
  settingsHref = ORIZ_SETTINGS_HREF,
  headerActions,
  sidebarHeader,
  sidebarFooter,
  collapsible = true,
  defaultSidebarCollapsed = false,
  currentPath = '/',
  breadcrumbs = [],
  footer,
  search = {},
  contentWidth = 'default',
  showThemeToggle = true,
  linkComponent = 'a',
  mainClassName,
  children,
}: SiteShellProps) {
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const sidebarId = React.useId();
  const sidebarRef = React.useRef<HTMLElement | null>(null);
  const isMobile = useIsMobile();
  const { collapsed, peek, toggle } = useSidebarRail(sidebarRef, {
    collapsible,
    defaultCollapsed: defaultSidebarCollapsed,
  });

  // The drawer is for phones only; close it when the window grows to the desktop layout.
  React.useEffect(() => {
    if (!isMobile) setDrawerOpen(false);
  }, [isMobile]);

  const hasSidebar = hasNavLinks(nav);
  const hasDrawer = hasSidebar || sections.length > 0;
  const closeDrawer = React.useCallback(() => setDrawerOpen(false), []);
  const searchEnabled = search !== false && search.enabled !== false;
  const searchConfig = search === false ? undefined : search;
  const fallbackItems = React.useMemo(() => collectFallbackItems(nav, sections), [nav, sections]);
  const peeking = collapsed && peek;
  const rail = collapsed && !peek;
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';

  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to main content
      </a>

      <SiteHeader
        brand={brand}
        sections={sections}
        currentPath={currentPath}
        actions={headerActions}
        onMenuOpen={hasDrawer ? () => setDrawerOpen(true) : undefined}
        menuOpen={drawerOpen}
        onSearchOpen={searchEnabled ? () => setSearchOpen(true) : undefined}
        searchLabel={searchConfig?.label ?? searchConfig?.placeholder ?? 'Search...'}
        settingsHref={settingsHref}
        showThemeToggle={showThemeToggle}
        linkComponent={linkComponent}
      />

      <div className="flex w-full flex-1">
        {hasSidebar && nav && (
          <aside
            ref={sidebarRef}
            id={sidebarId}
            data-slot="site-sidebar"
            data-state={collapsed ? 'collapsed' : 'expanded'}
            data-peek={peeking ? 'true' : undefined}
            className={cn(
              'relative hidden shrink-0 border-r bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out motion-reduce:transition-none lg:block',
              collapsed ? 'w-14' : 'w-64',
            )}
          >
            <div
              data-slot="site-sidebar-panel"
              className={cn(
                peeking
                  ? 'absolute inset-0 right-auto bottom-auto z-30 min-h-full w-64 border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-lg transition-[width,box-shadow] duration-200 ease-out motion-reduce:transition-none'
                  : 'w-full',
              )}
            >
              {collapsible && (
                <div className={cn('flex items-center px-2 pt-2', rail ? 'justify-center' : 'justify-end')}>
                  <LabelTooltip label={toggleLabel} side="right" delay={rail ? 0 : 300}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={toggle}
                      aria-label={toggleLabel}
                      aria-expanded={!collapsed}
                      aria-controls={sidebarId}
                      className="text-sidebar-foreground/80 transition-colors duration-150 ease-out hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:bg-sidebar-accent focus-visible:text-sidebar-accent-foreground motion-reduce:transition-none"
                    >
                      {collapsed ? (
                        <PanelLeftOpen className="size-4" aria-hidden="true" />
                      ) : (
                        <PanelLeftClose className="size-4" aria-hidden="true" />
                      )}
                    </Button>
                  </LabelTooltip>
                </div>
              )}
              {sidebarHeader && <div className={cn('p-2', rail && 'hidden')}>{sidebarHeader}</div>}
              <SidebarNav
                nav={nav}
                currentPath={currentPath}
                collapsed={collapsible ? rail : undefined}
                linkComponent={linkComponent}
              />
              {sidebarFooter && <div className={cn('p-2', rail && 'hidden')}>{sidebarFooter}</div>}
            </div>
          </aside>
        )}

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          <div
            className={cn(
              'mx-auto flex w-full flex-col gap-6 px-4 py-6 sm:px-6',
              CONTENT_WIDTH_CLASS[contentWidth],
              mainClassName,
            )}
          >
            {breadcrumbs.length > 0 && <SiteBreadcrumbs items={breadcrumbs} linkComponent={linkComponent} />}
            {children}
          </div>
        </main>
      </div>

      {footer && <SiteFooter {...footer} linkComponent={linkComponent} />}

      {hasDrawer && (
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent
            side="left"
            data-slot="site-drawer"
            className="w-72 gap-0 overflow-y-auto bg-sidebar p-0 text-sidebar-foreground sm:max-w-xs lg:hidden"
          >
            <SheetHeader className="border-b border-sidebar-border">
              <SheetTitle>{brand.name}</SheetTitle>
              <SheetDescription className="sr-only">Site menu</SheetDescription>
            </SheetHeader>
            {sidebarHeader && <div className="p-2">{sidebarHeader}</div>}
            {hasSidebar && nav && (
              <SidebarNav nav={nav} currentPath={currentPath} onNavigate={closeDrawer} linkComponent={linkComponent} />
            )}
            {sections.length > 0 && (
              <SidebarNav
                nav={{ label: 'Sections', items: sections }}
                heading="oriz.in"
                currentPath={currentPath}
                onNavigate={closeDrawer}
                linkComponent={linkComponent}
                className={cn(hasSidebar && 'border-t border-sidebar-border')}
              />
            )}
            {sidebarFooter && <div className="p-2">{sidebarFooter}</div>}
          </SheetContent>
        </Sheet>
      )}

      {searchEnabled && (
        <SearchPalette
          open={searchOpen}
          onOpenChange={setSearchOpen}
          bundlePath={searchConfig?.bundlePath}
          loadPagefind={searchConfig?.loadPagefind}
          fallbackItems={fallbackItems}
          placeholder={searchConfig?.placeholder ?? searchConfig?.label ?? 'Search...'}
          maxResults={searchConfig?.maxResults}
          debounceMs={searchConfig?.debounceMs}
          onNavigate={searchConfig?.onNavigate}
        />
      )}
    </div>
  );
}
