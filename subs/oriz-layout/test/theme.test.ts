// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, readThemeChoice, resolveTheme, saveThemeChoice, THEME_STORAGE_KEY, themeInitScript } from '../src/theme.js';

describe('theme helpers', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
    window.localStorage.clear();
  });

  afterEach(() => vi.restoreAllMocks());

  it.each([
    [null, true, 'light'],
    [undefined, true, 'light'],
    ['unknown', true, 'light'],
    ['light', true, 'light'],
    ['dark', false, 'dark'],
    ['system', true, 'dark'],
    ['system', false, 'light'],
  ])('resolves %s with system-dark %s to %s', (stored, prefersDark, expected) => {
    expect(resolveTheme(stored, prefersDark)).toBe(expected);
  });

  it('reads only valid choices and defaults to light if storage is unavailable', () => {
    expect(readThemeChoice(undefined)).toBe('light');
    expect(readThemeChoice({ getItem: () => { throw new Error('blocked'); } })).toBe('light');
    for (const value of ['light', 'dark', 'system'] as const) {
      window.localStorage.setItem(THEME_STORAGE_KEY, value);
      expect(readThemeChoice(window.localStorage)).toBe(value);
    }
    window.localStorage.setItem(THEME_STORAGE_KEY, 'invalid');
    expect(readThemeChoice(window.localStorage)).toBe('light');
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    expect(readThemeChoice(window.localStorage)).toBe('light');
  });

  it('persists each explicit choice, including system, and reports unavailable storage', () => {
    for (const value of ['light', 'dark', 'system'] as const) {
      expect(saveThemeChoice(value, window.localStorage)).toBe(true);
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(value);
      expect(readThemeChoice(window.localStorage)).toBe(value);
    }
    expect(saveThemeChoice('system', undefined)).toBe(false);
    expect(saveThemeChoice('system', {
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('unexpected removal'); },
    })).toBe(false);
  });

  it('applies .dark class and colorScheme to root element', () => {
    applyTheme(document.documentElement, 'dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');

    applyTheme(document.documentElement, 'light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it.each([
    [null, true, false],
    ['invalid', true, false],
    ['light', true, false],
    ['dark', false, true],
    ['system', true, true],
    ['system', false, false],
  ])('prepaints %s with system-dark %s without saving', (stored, systemDark, expectedDark) => {
    if (stored !== null) window.localStorage.setItem(THEME_STORAGE_KEY, stored);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: systemDark } as MediaQueryList);
    document.documentElement.classList.add('dark');

    new Function(themeInitScript)();

    expect(document.documentElement.classList.contains('dark')).toBe(expectedDark);
    expect(document.documentElement.style.colorScheme).toBe(expectedDark ? 'dark' : 'light');
    expect(setItem).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(stored);
  });

  it('prepaints light when storage reads fail even on a dark system', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    document.documentElement.classList.add('dark');
    new Function(themeInitScript)();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(setItem).not.toHaveBeenCalled();
  });
});
