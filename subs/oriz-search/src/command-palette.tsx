'use client';

import { useEffect, useRef, useState } from 'react';
import type { PaletteItem } from '@chirag127/oriz-core';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@chirag127/oriz-ui/command';

/** Optional site-owned index initialization, including deployment-specific Pagefind options. */
export type PagefindLoader = () => Promise<{
  search: (query: string) => Promise<{
    results: readonly { data: () => Promise<{ url: string; meta?: { title?: string } }> }[];
  }>;
}>;

/** Group items by `group` (default "Pages"), keeping the first-seen order of groups and items. */
export function groupPalette(items: readonly PaletteItem[]): { heading: string; items: PaletteItem[] }[] {
  const groups = new Map<string, PaletteItem[]>();
  for (const item of items) {
    const heading = item.group ?? 'Pages';
    const list = groups.get(heading) ?? [];
    list.push(item);
    groups.set(heading, list);
  }
  return [...groups].map(([heading, list]) => ({ heading, items: list }));
}

/**
 * The one Ctrl+K search of every Oriz site, built on shadcn Command. Opens on Ctrl/Cmd+K or any
 * [data-oriz-palette-open] click. Sites add their own entries (docs sections, posts) as items with a `group`.
 */
export function OrizCommandPalette({
  items,
  placeholder = 'Type to search pages and tools',
  bundlePath,
  loadPagefind,
  onNavigate = (url: string) => window.location.assign(url),
  open: controlledOpen,
  onOpenChange,
  returnFocusTarget,
}: {
  items: readonly PaletteItem[];
  placeholder?: string;
  bundlePath?: string;
  loadPagefind?: PagefindLoader;
  onNavigate?: (url: string) => void;
  /** Controlled hosts own opener/shortcut listeners, including intent before lazy loading. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The actual pointer opener or element focused before the opening shortcut. */
  returnFocusTarget?: HTMLElement | null;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [query, setQuery] = useState('');
  const [indexed, setIndexed] = useState<{ query: string; items: PaletteItem[] } | null>(null);
  // A prior query's hits must disappear in the same render as the new input, before its debounce/effect.
  const indexedItems = indexed?.query === query ? indexed.items : null;
  useEffect(() => {
    if (!open || (!bundlePath && !loadPagefind) || !query.trim()) { setIndexed(null); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        // Deployed Pagefind bundles live at a consumer-selected runtime URL, not a build-time module.
        const index = loadPagefind
          ? await loadPagefind()
          : await import(/* webpackIgnore: true */ /* @vite-ignore */ `${bundlePath!.replace(/\/$/, '')}/pagefind.js`);
        const result = await index.search(query);
        const data = await Promise.all(result.results.slice(0, 8).map((hit: { data: () => Promise<{ url: string; meta?: { title?: string } }> }) => hit.data()));
        if (!cancelled) setIndexed({ query, items: data.map((hit: { url: string; meta?: { title?: string } }) => ({ href: hit.url, label: hit.meta?.title || hit.url, group: 'Results' })) });
      } catch {
        if (!cancelled) setIndexed(null);
      }
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [open, bundlePath, loadPagefind, query]);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (controlledOpen !== undefined) return;
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!open) returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setOpen(!open);
      }
    };
    const click = (e: MouseEvent) => {
      const opener = (e.target as Element | null)?.closest?.<HTMLElement>('[data-oriz-palette-open]');
      if (opener && !open) {
        returnFocus.current = opener;
        setOpen(true);
      }
    };
    document.addEventListener('keydown', key);
    document.addEventListener('click', click);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('click', click);
    };
  }, [open, controlledOpen, onOpenChange]);
  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Search"
      description={placeholder}
      onCloseAutoFocus={(event) => {
        // External Astro/React openers are not Radix DialogTriggers. Restore the exact
        // pointer opener or pre-shortcut focus; use another search opener if it vanished.
        const previous = controlledOpen === undefined ? returnFocus.current : returnFocusTarget;
        const target = previous?.isConnected && !previous.matches(':disabled')
          ? previous
          : document.querySelector<HTMLElement>('[data-oriz-palette-open]:not(:disabled)');
        returnFocus.current = null;
        if (target) {
          event.preventDefault();
          target.focus();
        }
      }}
    >
      <CommandInput placeholder={placeholder} value={query} onValueChange={setQuery} />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        {groupPalette(indexedItems ?? items).map((g) => (
          <CommandGroup key={g.heading} heading={g.heading}>
            {g.items.map((i) => (
              <CommandItem
                key={i.href}
                value={`${i.label} ${i.href} ${indexedItems ? query : ''}`}
                keywords={i.hint ? [i.hint] : undefined}
                onSelect={() => {
                  setOpen(false);
                  setQuery('');
                  onNavigate(i.href);
                }}
              >
                <span>{i.label}</span>
                {i.hint && <span className="ml-auto truncate text-xs text-muted-foreground">{i.hint}</span>}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
