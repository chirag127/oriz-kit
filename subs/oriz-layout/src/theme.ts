export type Theme = 'light' | 'dark';

/** What the visitor picked in the theme menu. `system` follows the operating system setting. */
export type ThemeChoice = Theme | 'system';

/** localStorage key that holds the chosen theme. No key means `system`. */
export const THEME_STORAGE_KEY = 'theme';

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'light' || value === 'dark' || value === 'system';
}

/** A saved choice wins; otherwise follow the system setting. */
export function resolveTheme(stored: string | null | undefined, prefersDark: boolean): Theme {
  if (stored === 'light' || stored === 'dark') return stored;
  return prefersDark ? 'dark' : 'light';
}

/** Reads the saved choice. Blocked storage (private mode, site data off) counts as `system`. */
export function readThemeChoice(storage: Pick<Storage, 'getItem'> | undefined): ThemeChoice {
  try {
    const stored = storage?.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return 'system';
  }
}

/**
 * Saves the choice (`system` removes the key). Returns false when storage is blocked;
 * the choice then lasts only for this page.
 */
export function saveThemeChoice(
  choice: ThemeChoice,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined,
): boolean {
  if (!storage) return false;
  try {
    if (choice === 'system') storage.removeItem(THEME_STORAGE_KEY);
    else storage.setItem(THEME_STORAGE_KEY, choice);
    return true;
  } catch {
    return false;
  }
}

/** Sets the `.dark` class and `color-scheme` on the root element. */
export function applyTheme(root: HTMLElement, theme: Theme): void {
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
}

/**
 * Inline script for `<head>` that applies the theme before first paint, so the page does not flash.
 * When storage is blocked reading throws; the script then follows the system setting.
 * Render it with `<ThemeScript />` and add `suppressHydrationWarning` to `<html>`.
 */
export const themeInitScript = `(()=>{let s=null;try{s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})}catch{}const d=s==='dark'||(s!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);const r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light'})()`;
