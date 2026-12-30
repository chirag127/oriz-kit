'use client';

import { Moon, Sun } from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/utils.js';
import { applyTheme, resolveTheme, THEME_STORAGE_KEY, type Theme } from '../theme.js';
import { Button } from '../ui/button.js';
import { LabelTooltip } from './label-tooltip.js';

export interface ThemeToggleProps {
  className?: string;
}

function readStoredTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage may be disabled in private windows; the in-memory toggle still works.
  }
}

/** Light/dark mode toggle button that syncs `.dark` on `<html>` and persists to `localStorage`. */
export function ThemeToggle({ className }: ThemeToggleProps) {
  const [theme, setTheme] = React.useState<Theme>('light');
  const followsSystem = React.useRef(false);

  React.useEffect(() => {
    const stored = readStoredTheme();
    followsSystem.current = stored === 'system';
    const media = followsSystem.current && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;
    const initial = resolveTheme(stored, media?.matches ?? false);
    setTheme(initial);
    applyTheme(document.documentElement, initial);

    const onSystemChange = (event: MediaQueryListEvent) => {
      if (!followsSystem.current) return;
      const next = resolveTheme('system', event.matches);
      setTheme(next);
      applyTheme(document.documentElement, next);
    };
    media?.addEventListener('change', onSystemChange);
    return () => media?.removeEventListener('change', onSystemChange);
  }, []);

  const toggle = React.useCallback(() => {
    followsSystem.current = false;
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      applyTheme(document.documentElement, next);
      writeStoredTheme(next);
      return next;
    });
  }, []);

  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <LabelTooltip label={label} side="bottom">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={toggle}
        aria-label={label}
        className={cn(
          'relative focus-visible:bg-accent focus-visible:text-accent-foreground motion-reduce:transition-none',
          className,
        )}
      >
        <Sun
          className="size-4 scale-100 rotate-0 transition-transform motion-reduce:transition-none dark:scale-0 dark:-rotate-90"
          aria-hidden="true"
        />
        <Moon
          className="absolute size-4 scale-0 rotate-90 transition-transform motion-reduce:transition-none dark:scale-100 dark:rotate-0"
          aria-hidden="true"
        />
      </Button>
    </LabelTooltip>
  );
}
