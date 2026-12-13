export type ThemeChoice = 'light' | 'dark' | 'system';

const KEY = 'theme';

/** Read the stored theme choice. Missing or blocked storage means "system". */
export function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Store the choice. "system" removes the key so the OS setting wins. */
export function writeTheme(choice: ThemeChoice): void {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
}

export function resolveDark(choice: ThemeChoice, systemDark: boolean): boolean {
  return choice === 'dark' || (choice === 'system' && systemDark);
}

export function applyTheme(root: HTMLElement, choice: ThemeChoice, systemDark: boolean): void {
  root.classList.toggle('dark', resolveDark(choice, systemDark));
}

/** Indexes of labels that contain every word of the query, in order of the input list. */
export function filterPalette(labels: readonly string[], query: string): number[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const out: number[] = [];
  labels.forEach((label, i) => {
    const l = label.toLowerCase();
    if (words.every((w) => l.includes(w))) out.push(i);
  });
  return out;
}
