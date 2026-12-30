// Keep Astro compilation in Node SSR mode; install a fresh DOM only for browser execution.
// @vitest-environment node
import { runInNewContext } from 'node:vm';
import { Window } from 'happy-dom';
import { createElement, act } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BaseLayout from '@chirag127/oriz-astro/BaseLayout.astro';
import Header from '@chirag127/oriz-astro/Header.astro';
import { initShellMenus } from '@chirag127/oriz-browser';
import { OrizHeader, themeInitScript } from '../src/index.js';
import { astro } from './helpers.js';

const headerProps = { name: 'Example', homeHref: '/', search: false as const };
const layoutProps = { title: 'Example', description: 'Example', siteName: 'Example', siteUrl: 'https://example.invalid' };
const cases = [
  { stored: null, systemDark: true, choice: 'light', dark: false },
  { stored: 'invalid', systemDark: true, choice: 'light', dark: false },
  { stored: 'blocked', systemDark: true, choice: 'light', dark: false },
  { stored: 'light', systemDark: true, choice: 'light', dark: false },
  { stored: 'dark', systemDark: false, choice: 'dark', dark: true },
  { stored: 'system', systemDark: true, choice: 'system', dark: true },
  { stored: 'system', systemDark: false, choice: 'system', dark: false },
] as const;

let cleanup: (() => void) | undefined;
let root: Root | undefined;
let dom: Window;
beforeEach(() => {
  dom = new Window({ url: 'https://example.invalid' });
  vi.stubGlobal('window', dom);
  vi.stubGlobal('document', dom.document);
  vi.stubGlobal('HTMLElement', dom.HTMLElement);
  vi.stubGlobal('Node', dom.Node);
  vi.stubGlobal('DOMParser', dom.DOMParser);
  vi.stubGlobal('navigator', dom.navigator);
});
afterEach(async () => {
  cleanup?.();
  cleanup = undefined;
  if (root) await act(async () => root!.unmount());
  root = undefined;
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.className = '';
  document.documentElement.style.colorScheme = '';
  vi.restoreAllMocks();
  await dom.happyDOM.abort();
  vi.unstubAllGlobals();
});

describe.each(['Astro', 'React'] as const)('%s theme prepaint and hydration', (framework) => {
  it.each(cases)('keeps $stored with systemDark=$systemDark consistent without seeding storage', async ({ stored, systemDark, choice, dark }) => {
    const storage = {
      getItem: vi.fn(() => {
        if (stored === 'blocked') throw new Error('Storage unavailable');
        return stored;
      }),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: systemDark,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);

    let script: string;
    if (framework === 'Astro') {
      const html = await astro(BaseLayout, layoutProps);
      const page = new DOMParser().parseFromString(html, 'text/html');
      document.head.innerHTML = page.head.innerHTML;
      document.body.innerHTML = await astro(Header, headerProps);
      expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('light');
      script = document.head.querySelector('script')!.textContent!;
    } else {
      document.head.innerHTML = '<meta name="theme-color" content="#f7f5f0">';
      document.body.innerHTML = `<div id="mount">${renderToString(createElement(OrizHeader, headerProps))}</div>`;
      script = themeInitScript;
    }

    runInNewContext(script, { document, window, localStorage: storage });
    const assertTheme = () => {
      expect(document.documentElement.classList.contains('dark')).toBe(dark);
      expect(document.documentElement.style.colorScheme).toBe(dark ? 'dark' : 'light');
      expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(dark ? '#111820' : '#f7f5f0');
    };
    assertTheme();
    if (framework === 'Astro') {
      cleanup = initShellMenus();
    } else {
      await act(async () => {
        root = hydrateRoot(document.getElementById('mount')!, createElement(OrizHeader, headerProps));
      });
    }
    assertTheme();
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')) {
      expect(button.getAttribute('aria-pressed')).toBe(String(button.dataset.themeChoice === choice));
    }
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
  });

  it('persists an explicit System choice from the rendered header', async () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: vi.fn((key: string) => values.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
      removeItem: vi.fn((key: string) => { values.delete(key); }),
    };
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('navigator', {
      locks: { request: async (_name: string, _options: LockOptions, callback: (lock: object) => boolean) => callback({}) },
    });
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);

    if (framework === 'Astro') {
      document.body.innerHTML = await astro(Header, headerProps);
      cleanup = initShellMenus();
    } else {
      document.body.innerHTML = `<div id="mount">${renderToString(createElement(OrizHeader, headerProps))}</div>`;
      await act(async () => {
        root = hydrateRoot(document.getElementById('mount')!, createElement(OrizHeader, headerProps));
      });
    }
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-theme-choice="system"]')!.click();
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.querySelector('[data-theme-choice="system"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(storage.setItem).toHaveBeenCalledWith('theme', 'system');
    expect(storage.removeItem).not.toHaveBeenCalled();
  });
});
