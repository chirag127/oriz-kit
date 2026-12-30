'use client';

import type { ReactNode } from 'react';
import { cn } from '../lib/utils.js';
import type { LinkComponent } from '../link.js';
import type { NavItem } from '../nav.js';

/** One link column in the site footer. */
export interface FooterColumn {
  title: string;
  items: readonly NavItem[];
}

export interface SiteFooterProps {
  brandName?: string;
  tagline?: string;
  columns?: readonly FooterColumn[];
  bottom?: ReactNode;
  linkComponent?: LinkComponent;
  className?: string;
}

/** Site footer matching the oriz-pdf grid layout and accessible `<nav>` landmarks. */
export function SiteFooter({
  brandName,
  tagline,
  columns = [],
  bottom,
  linkComponent: Link = 'a',
  className,
}: SiteFooterProps) {
  const hasBrand = Boolean(brandName || tagline);
  const totalCols = (hasBrand ? 1 : 0) + columns.length;
  const gridCols =
    totalCols >= 4
      ? 'sm:grid-cols-2 lg:grid-cols-4'
      : totalCols === 3
        ? 'sm:grid-cols-3'
        : totalCols === 2
          ? 'sm:grid-cols-2'
          : '';

  return (
    <footer className={cn('mt-16 border-t bg-background', className)}>
      <div className="mx-auto max-w-5xl px-4 py-10 text-sm sm:px-6">
        {totalCols > 0 && (
          <div className={cn('grid gap-8', gridCols)}>
            {hasBrand && (
              <div className="space-y-2">
                {brandName && <p className="font-semibold text-foreground">{brandName}</p>}
                {tagline && <p className="text-muted-foreground">{tagline}</p>}
              </div>
            )}
            {columns.map((column) => (
              <nav key={column.title} aria-label={`Footer: ${column.title}`}>
                <p className="mb-2 font-semibold text-foreground">{column.title}</p>
                <ul className="grid gap-1">
                  {column.items.map((item) => (
                    <li key={`${item.href}:${item.title}`}>
                      <Link
                        href={item.href}
                        className="text-muted-foreground transition-colors hover:text-foreground hover:underline"
                      >
                        {item.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        )}
        {bottom && (
          <div className={cn('text-xs text-muted-foreground', totalCols > 0 && 'mt-8 border-t pt-6')}>{bottom}</div>
        )}
      </div>
    </footer>
  );
}
