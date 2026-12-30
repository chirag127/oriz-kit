'use client';

import * as React from 'react';
import type { NavItem } from '../nav.js';
import {
  createPagefindLoader,
  DEFAULT_PAGEFIND_PATH,
  type PagefindModule,
  type SearchHit,
  toSearchHit,
} from '../search/pagefind.js';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../ui/command.js';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog.js';

export interface SearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Folder holding `pagefind.js` (default: `/pagefind/`). */
  bundlePath?: string;
  /** Optional custom loader (mainly for tests or custom base paths). */
  loadPagefind?: () => Promise<PagefindModule>;
  /** Quick links shown before a query is typed, or when the Pagefind index is unavailable (e.g. in dev). */
  fallbackItems?: readonly NavItem[];
  placeholder?: string;
  maxResults?: number;
  debounceMs?: number;
  /** Called when the user picks a result. Defaults to `window.location.assign(url)`. */
  onNavigate?: (url: string) => void;
}

function defaultNavigate(url: string): void {
  window.location.assign(url);
}

function filterFallback(items: readonly NavItem[], query: string, limit: number): SearchHit[] {
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? items.filter((item) => item.title.toLowerCase().includes(needle) || item.href.toLowerCase().includes(needle))
    : items;
  return matches.slice(0, limit).map((item) => ({ url: item.href, title: item.title, excerpt: '' }));
}

/**
 * Search dialog body, loaded lazily by `SearchPalette` only after the user opens search.
 * Imports Pagefind on first open and runs `debouncedSearch` as the user types.
 */
export default function SearchDialog({
  open,
  onOpenChange,
  bundlePath = DEFAULT_PAGEFIND_PATH,
  loadPagefind,
  fallbackItems = [],
  placeholder = 'Search...',
  maxResults = 8,
  debounceMs = 150,
  onNavigate = defaultNavigate,
}: SearchDialogProps) {
  const [query, setQuery] = React.useState('');
  const [hits, setHits] = React.useState<SearchHit[]>([]);
  const [status, setStatus] = React.useState<'idle' | 'loading' | 'ready' | 'unavailable'>('idle');
  const pagefindRef = React.useRef<PagefindModule | null>(null);
  const defaultLoader = React.useMemo(() => createPagefindLoader(bundlePath), [bundlePath]);
  const loader = loadPagefind ?? defaultLoader;

  React.useEffect(() => {
    if (!open) return;
    if (pagefindRef.current) {
      setStatus('ready');
      return;
    }

    let cancelled = false;
    setStatus('loading');
    loader()
      .then((mod) => {
        if (cancelled) return;
        pagefindRef.current = mod;
        setStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('unavailable');
      });

    return () => {
      cancelled = true;
    };
  }, [open, loader]);

  React.useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setHits([]);
      return;
    }

    const pagefind = pagefindRef.current;
    if (!pagefind) {
      if (status === 'unavailable') {
        setHits(filterFallback(fallbackItems, trimmed, maxResults));
      }
      return;
    }

    let cancelled = false;
    (async () => {
      const response = await pagefind.debouncedSearch(trimmed, undefined, debounceMs);
      if (cancelled || response === null) return;
      const top = response.results.slice(0, maxResults);
      const data = await Promise.all(top.map((result) => result.data()));
      if (cancelled) return;
      setHits(data.map(toSearchHit));
    })().catch(() => {
      if (!cancelled) setHits([]);
    });

    return () => {
      cancelled = true;
    };
  }, [open, query, status, fallbackItems, maxResults, debounceMs]);

  const handleSelect = React.useCallback(
    (url: string) => {
      onOpenChange(false);
      setQuery('');
      onNavigate(url);
    },
    [onOpenChange, onNavigate],
  );

  const trimmed = query.trim();
  const quickLinks = !trimmed ? filterFallback(fallbackItems, '', maxResults) : [];
  const itemsToShow = trimmed ? hits : quickLinks;
  const heading = trimmed ? 'Results' : 'Quick links';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader className="sr-only">
        <DialogTitle>Search</DialogTitle>
        <DialogDescription>Search pages and tools across the site.</DialogDescription>
      </DialogHeader>
      <DialogContent className="overflow-hidden p-0">
        <Command
          shouldFilter={false}
          className="**:data-[slot=command-input-wrapper]:h-12 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]]:px-2 [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-3 [&_[cmdk-item]_svg]:h-5 [&_[cmdk-item]_svg]:w-5"
        >
          <CommandInput placeholder={placeholder} value={query} onValueChange={setQuery} />
          <CommandList>
            {status === 'loading' && trimmed && (
              <div className="py-6 text-center text-sm text-muted-foreground">Loading search index...</div>
            )}
            {itemsToShow.length === 0 && !(status === 'loading' && trimmed) && (
              <CommandEmpty>
                {trimmed
                  ? status === 'unavailable' && fallbackItems.length === 0
                    ? 'Search index is not available yet.'
                    : 'No matching pages found.'
                  : 'Type to search.'}
              </CommandEmpty>
            )}
            {itemsToShow.length > 0 && (
              <CommandGroup heading={heading}>
                {itemsToShow.map((hit) => (
                  <CommandItem
                    key={hit.url}
                    value={`${hit.title} ${hit.url}`}
                    onSelect={() => handleSelect(hit.url)}
                    className="flex flex-col items-start gap-0.5"
                  >
                    <span className="font-medium text-foreground">{hit.title}</span>
                    {hit.excerpt && <span className="line-clamp-2 text-xs text-muted-foreground">{hit.excerpt}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
