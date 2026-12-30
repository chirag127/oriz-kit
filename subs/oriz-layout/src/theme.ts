export type Theme = 'light' | 'dark';

/** What the visitor picked in the theme menu. `system` follows the operating system setting. */
export type ThemeChoice = Theme | 'system';

/** localStorage key that holds the chosen theme. No valid choice means `light`. */
export const THEME_STORAGE_KEY = 'theme';

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'light' || value === 'dark' || value === 'system';
}

/** An explicit system choice follows the OS; a missing or invalid choice defaults to light. */
export function resolveTheme(stored: string | null | undefined, prefersDark: boolean): Theme {
  if (stored === 'dark' || (stored === 'system' && prefersDark)) return 'dark';
  return 'light';
}

/** Reads the saved choice. Missing, invalid or blocked storage defaults to light. */
export function readThemeChoice(storage: Pick<Storage, 'getItem'> | undefined): ThemeChoice {
  try {
    const stored = storage?.getItem(THEME_STORAGE_KEY);
    return isThemeChoice(stored) ? stored : 'light';
  } catch {
    return 'light';
  }
}

/**
 * Saves the choice, including an explicit `system` preference. Returns false when storage is blocked;
 * the choice then lasts only for this page.
 */
export function saveThemeChoice(
  choice: ThemeChoice,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(THEME_STORAGE_KEY, choice);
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
 * Missing, invalid or blocked storage defaults to light; only an explicit system choice follows the OS.
 * Render it in the document head and add `suppressHydrationWarning` to `<html>`.
 */
export const themeInitScript = `(()=>{let s=null;try{s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})}catch{}const d=s==='dark'||(s==='system'&&typeof matchMedia==='function'&&matchMedia('(prefers-color-scheme: dark)').matches);const r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light'})()`;
