'use client';

import { useEffect, useState } from 'react';
import type { NavItem } from '../index.js';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './command.js';

/** Ctrl+K command palette built on shadcn Command. Opens on Ctrl/Cmd+K or any [data-oriz-palette-open] click. */
export function OrizCommandPalette({ items }: { items: readonly NavItem[] }) {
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
    <CommandDialog open={open} onOpenChange={setOpen} title="Search pages" description="Type to search pages and tools">
      <CommandInput placeholder="Type to search pages and tools" />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        <CommandGroup heading="Pages">
          {items.map((i) => (
            <CommandItem key={i.href} value={i.label} onSelect={() => window.location.assign(i.href)}>
              {i.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
