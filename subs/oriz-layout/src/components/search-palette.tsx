'use client';

import * as React from 'react';
import type { NavItem } from '../nav.js';
import type { PagefindModule } from '../search/pagefind.js';

const LazySearchDialog = React.lazy(() => import('./search-dialog.js'));

export interface SearchPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bundlePath?: string;
  loadPagefind?: () => Promise<PagefindModule>;
  fallbackItems?: readonly NavItem[];
  placeholder?: string;
  maxResults?: number;
  debounceMs?: number;
  onNavigate?: (url: string) => void;
  /** Listen for Ctrl+K / Cmd+K globally (default: true). */
  enableShortcut?: boolean;
}

/**
 * Lazy Ctrl+K / Cmd+K Pagefind search palette.
 * Neither the `cmdk` dialog chunk nor `/pagefind/pagefind.js` is loaded until the palette is opened.
 */
export function SearchPalette({ open, onOpenChange, enableShortcut = true, ...dialogProps }: SearchPaletteProps) {
  const [hasOpened, setHasOpened] = React.useState(open);

  React.useEffect(() => {
    if (open) setHasOpened(true);
  }, [open]);

  React.useEffect(() => {
    if (!enableShortcut) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableShortcut, open, onOpenChange]);

  if (!hasOpened) return null;

  return (
    <React.Suspense fallback={null}>
      <LazySearchDialog open={open} onOpenChange={onOpenChange} {...dialogProps} />
    </React.Suspense>
  );
}
