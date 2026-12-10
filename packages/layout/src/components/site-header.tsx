'use client';

import { Menu, Search, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/utils.js';
import type { LinkComponent } from '../link.js';
import { isActiveHref, isSectionActive, type NavItem } from '../nav.js';
import { Button, buttonVariants } from '../ui/button.js';
import { ThemeToggle } from './theme-toggle.js';

export interface SiteBrand {
  name: string;
  href?: string;
  /** Logo element shown before the name. */
  icon?: ReactNode;
}

export interface SiteHeaderProps {
  brand: SiteBrand;
  /** Global site sections shown from 1024px (for example `ORIZ_SECTIONS`). */
  sections?: readonly NavItem[];
  currentPath?: string;
  /** Extra controls shown before the settings gear and the theme toggle. */
  actions?: ReactNode;
  /** Opens the phone drawer. Omit to hide the menu button. The button shows only below 1024px. */
  onMenuOpen?: () => void;
  /** Whether the phone drawer is open, for `aria-expanded`. */
  menuOpen?: boolean;
  /** Opens the Ctrl+K search palette. Omit to hide the search button. */
  onSearchOpen?: () => void;
  searchLabel?: string;
  /** Settings page (AI and account) for the gear button next to the theme toggle. Omit or pass `false` to hide it. */
  settingsHref?: string | false;
  showThemeToggle?: boolean;
  linkComponent?: LinkComponent;
  className?: string;
}

/** Full-width site header. It is not sticky: it scrolls away with the page. */
export function SiteHeader({
  brand,
  sections = [],
  currentPath = '/',
  actions,
  onMenuOpen,
  menuOpen = false,
  onSearchOpen,
  searchLabel = 'Search...',
  settingsHref = false,
  showThemeToggle = true,
  linkComponent: Link = 'a',
  className,
}: SiteHeaderProps) {
  return (
    <header className={cn('w-full shrink-0 border-b bg-background', className)}>
      <div className="flex h-14 w-full items-center gap-2 px-3 sm:px-4">
        {onMenuOpen && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onMenuOpen}
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            className="size-8 lg:hidden"
          >
            <Menu aria-hidden="true" />
          </Button>
        )}

        <Link
          href={brand.href ?? '/'}
          className="inline-flex shrink-0 items-center gap-2 rounded-md px-1 text-sm font-semibold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {brand.icon}
          <span>{brand.name}</span>
        </Link>

        {sections.length > 0 && (
          <nav aria-label="Sections" className="ml-4 hidden items-center gap-1 lg:flex">
            {sections.map((item) => {
              const exact = isActiveHref(item.href, currentPath);
              const active = exact || isSectionActive(item.href, currentPath);
              return (
                <Link
                  key={`${item.href}:${item.title}`}
                  href={item.href}
                  aria-current={exact ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground [&>svg]:size-4',
                    active ? 'bg-accent text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {item.icon}
                  {item.title}
                </Link>
              );
            })}
          </nav>
        )}

        <div className="ml-auto flex items-center gap-1">
          {onSearchOpen && (
            <search className="flex items-center">
              <Button
                type="button"
                variant="outline"
                onClick={onSearchOpen}
                aria-label={searchLabel}
                aria-keyshortcuts="Control+K Meta+K"
                className="h-9 w-9 justify-center px-0 text-muted-foreground md:w-56 md:justify-between md:px-3"
              >
                <span className="flex items-center gap-2 truncate">
                  <Search className="size-4 shrink-0" aria-hidden="true" />
                  <span className="hidden truncate md:inline">{searchLabel}</span>
                </span>
                <kbd className="pointer-events-none hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground md:inline-block">
                  Ctrl K
                </kbd>
              </Button>
            </search>
          )}
          {actions}
          {settingsHref && (
            <Link
              href={settingsHref}
              aria-current={isActiveHref(settingsHref, currentPath) ? 'page' : undefined}
              className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }))}
            >
              <Settings className="size-4" aria-hidden="true" />
              <span className="sr-only">Settings</span>
            </Link>
          )}
          {showThemeToggle && <ThemeToggle />}
        </div>
      </div>
    </header>
  );
}
