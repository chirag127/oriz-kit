'use client';

import { useEffect, useState } from 'react';
import type { PaletteItem } from '../shell/model.js';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './command.js';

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
}: {
  items: readonly PaletteItem[];
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const click = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-oriz-palette-open]')) setOpen(true);
    };
    document.addEventListener('keydown', key);
    document.addEventListener('click', click);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('click', click);
    };
  }, []);
  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Search" description={placeholder}>
      <CommandInput placeholder={placeholder} />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        {groupPalette(items).map((g) => (
          <CommandGroup key={g.heading} heading={g.heading}>
            {g.items.map((i) => (
              <CommandItem
                key={i.href}
                value={`${i.label} ${i.href}`}
                keywords={i.hint ? [i.hint] : undefined}
                onSelect={() => {
                  setOpen(false);
                  window.location.assign(i.href);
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
