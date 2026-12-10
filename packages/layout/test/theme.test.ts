// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, resolveTheme, THEME_STORAGE_KEY, themeInitScript } from '../src/theme.js';

describe('theme helpers', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
    window.localStorage.clear();
  });

  it('resolves stored theme before system preference', () => {
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme('unknown', false)).toBe('light');
  });

  it('applies .dark class and colorScheme to root element', () => {
    applyTheme(document.documentElement, 'dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');

    applyTheme(document.documentElement, 'light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('runs themeInitScript with stored preference and falls back when storage throws', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    new Function(themeInitScript)();
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    document.documentElement.classList.remove('dark');
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const matchSpy = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
    } as MediaQueryList);

    try {
      new Function(themeInitScript)();
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    } finally {
      getItemSpy.mockRestore();
      matchSpy.mockRestore();
    }
  });
});
