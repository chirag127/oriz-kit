import { runInNewContext } from 'node:vm';
import { Window } from 'happy-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, initShellMenus, readTheme, themeInitScript, writeTheme } from '../src/client.js';

const themeBackgrounds = { light: '#f7f5f0', dark: '#111820' };

const windows: Window[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  for (const window of windows.splice(0)) window.happyDOM.abort();
});

function fixture() {
  const window = new Window({ url: 'http://localhost/' });
  windows.push(window);
  const document = window.document as unknown as Document;
  document.head.innerHTML = '<meta name="theme-color" content="#ff00ff">';
  document.body.innerHTML = `<details data-oriz-menu open>
    <summary>Theme</summary>
    <button type="button" data-theme-choice="dark">Dark</button>
    <button type="button" data-theme-choice="light">Light</button>
    <button type="button" data-theme-choice="system">System</button>
  </details><span data-oriz-theme-status class="sr-only" role="status" aria-live="polite" aria-atomic="true"></span>`;
  vi.stubGlobal('localStorage', window.localStorage);
  vi.stubGlobal('navigator', { locks: undefined });
  return { window, document, root: document.documentElement };
}

function controlledLocks() {
  const requests: {
    name: string;
    options: LockOptions;
    finish: (available: boolean) => void;
    fail: (error: Error) => void;
  }[] = [];
  const request = vi.fn((name: string, options: LockOptions, callback: (lock: Lock | null) => boolean) => {
    const { promise, resolve, reject } = Promise.withResolvers<boolean>();
    requests.push({
      name,
      options,
      finish(available) {
        try {
          resolve(callback(available ? { name, mode: 'exclusive' } : null));
        } catch (error) {
          reject(error);
        }
      },
      fail: reject,
    });
    return promise;
  });
  vi.stubGlobal('navigator', { locks: { request } });
  return { requests, request };
}

function controlledSystemTheme(window: Window, dark: boolean) {
  let onChange: (() => void) | undefined;
  const media = {
    matches: dark,
    addEventListener(_type: string, listener: () => void) {
      onChange = listener;
    },
    removeEventListener() {
      onChange = undefined;
    },
  };
  vi.spyOn(window, 'matchMedia').mockImplementation((() => media) as typeof window.matchMedia);
  return (matches: boolean) => {
    media.matches = matches;
    onChange?.();
  };
}

function chooseTheme(document: Document, choice: string) {
  const button = document.querySelector<HTMLButtonElement>(`[data-theme-choice="${choice}"]`);
  if (!button) throw new Error('Missing theme choice in fixture');
  button.click();
}

async function finishThemeAction() {
  // Lock resolution, writeTheme completion, then the menu's announcement.
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('theme and keyboard accessibility', () => {
  it.each(['light', 'dark'] as const)('keeps native controls and browser chrome in the selected %s theme', (choice) => {
    const { document, root } = fixture();
    applyTheme(root, choice, choice === 'light');
    expect(root.classList.contains('dark')).toBe(choice === 'dark');
    expect(root.style.colorScheme).toBe(choice);
    expect(document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content).toBe(
      themeBackgrounds[choice],
    );
  });

  it.each(
    [false, true].flatMap((systemDark) =>
      [
        { name: 'missing', stored: null, choice: 'light', blocked: false },
        { name: 'invalid', stored: 'unexpected', choice: 'light', blocked: false },
        { name: 'blocked', stored: null, choice: 'light', blocked: true },
        { name: 'saved light', stored: 'light', choice: 'light', blocked: false },
        { name: 'saved dark', stored: 'dark', choice: 'dark', blocked: false },
        { name: 'saved system', stored: 'system', choice: 'system', blocked: false },
      ].map((test) => ({ ...test, systemDark })),
    ),
  )('uses $choice for $name storage with system dark=$systemDark before and after hydration', (test) => {
    const { document, root, window } = fixture();
    const storage = {
      getItem: vi.fn(() => {
        if (test.blocked) throw new Error('Storage blocked');
        return test.stored;
      }),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    vi.stubGlobal('localStorage', storage);
    const setSystemDark = controlledSystemTheme(window, test.systemDark);
    const assertAppearance = (systemDark: boolean) => {
      const dark = test.choice === 'dark' || (test.choice === 'system' && systemDark);
      expect(root.classList.contains('dark')).toBe(dark);
      expect(root.style.colorScheme).toBe(dark ? 'dark' : 'light');
      expect(document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content).toBe(
        dark ? themeBackgrounds.dark : themeBackgrounds.light,
      );
    };

    expect(readTheme()).toBe(test.choice);
    runInNewContext(themeInitScript, {
      document,
      localStorage: storage,
      window: { matchMedia: () => ({ matches: test.systemDark }) },
    });
    assertAppearance(test.systemDark);
    const cleanup = initShellMenus(document);
    try {
      assertAppearance(test.systemDark);
      expect(document.querySelector(`[data-theme-choice="${test.choice}"]`)?.getAttribute('aria-pressed')).toBe('true');
      setSystemDark(!test.systemDark);
      assertAppearance(!test.systemDark);
      expect(storage.setItem).not.toHaveBeenCalled();
      expect(storage.removeItem).not.toHaveBeenCalled();
    } finally {
      cleanup();
    }
  });

  it('follows system changes only while System is selected', () => {
    const { document, root, window } = fixture();
    window.localStorage.setItem('theme', 'system');
    const setSystemDark = controlledSystemTheme(window, false);
    const cleanup = initShellMenus(document);
    try {
      expect(root.style.colorScheme).toBe('light');
      setSystemDark(true);
      expect(root.style.colorScheme).toBe('dark');
      setSystemDark(false);
      expect(root.style.colorScheme).toBe('light');
      chooseTheme(document, 'light');
      setSystemDark(true);
      expect(root.style.colorScheme).toBe('light');
    } finally {
      cleanup();
    }
  });

  it('restores a saved System choice after reload and continues following the OS', async () => {
    const { document, root, window } = fixture();
    const setSystemDark = controlledSystemTheme(window, false);
    const locks = controlledLocks();
    const cleanup = initShellMenus(document);
    chooseTheme(document, 'system');
    locks.requests[0].finish(true);
    await finishThemeAction();
    expect(window.localStorage.getItem('theme')).toBe('system');
    cleanup();

    setSystemDark(true);
    runInNewContext(themeInitScript, {
      document,
      localStorage: window.localStorage,
      window: { matchMedia: () => ({ matches: true }) },
    });
    expect(root.style.colorScheme).toBe('dark');
    const cleanupReloaded = initShellMenus(document);
    try {
      expect(document.querySelector('[data-theme-choice="system"]')?.getAttribute('aria-pressed')).toBe('true');
      expect(root.style.colorScheme).toBe('dark');
      setSystemDark(false);
      expect(root.style.colorScheme).toBe('light');
    } finally {
      cleanupReloaded();
    }
  });

  it('adopts same-tab System and reset applications while cancelling pending header writes', async () => {
    const { document, root, window } = fixture();
    const setSystemDark = controlledSystemTheme(window, true);
    const locks = controlledLocks();
    const cleanup = initShellMenus(document);
    try {
      chooseTheme(document, 'dark');
      window.localStorage.setItem('theme', 'system');
      applyTheme(root, 'system', true);
      expect(document.querySelector('[data-theme-choice="system"]')?.getAttribute('aria-pressed')).toBe('true');
      expect(document.querySelector('[data-oriz-theme-status]')?.textContent).toBe('Theme updated on this page.');
      setSystemDark(false);
      expect(root.style.colorScheme).toBe('light');
      setSystemDark(true);
      expect(root.style.colorScheme).toBe('dark');
      locks.requests[0].finish(true);
      await finishThemeAction();
      expect(window.localStorage.getItem('theme')).toBe('system');

      chooseTheme(document, 'dark');
      window.localStorage.removeItem('theme');
      applyTheme(root, readTheme(), true);
      locks.requests[1].finish(true);
      await finishThemeAction();
      expect(window.localStorage.getItem('theme')).toBeNull();
      expect(document.querySelector('[data-theme-choice="light"]')?.getAttribute('aria-pressed')).toBe('true');
      setSystemDark(false);
      setSystemDark(true);
      expect(root.style.colorScheme).toBe('light');
    } finally {
      cleanup();
    }
  });

  it.each(['before', 'after'] as const)(
    'retains a synchronously superseding choice when its subscriber runs %s the shell listener',
    async (order) => {
      const { document, root, window } = fixture();
      const setSystemDark = controlledSystemTheme(window, true);
      const locks = controlledLocks();
      const changes: string[] = [];
      const supersede = (event: Event) => {
        if ((event as CustomEvent<string>).detail !== 'dark') return;
        window.localStorage.setItem('theme', 'system');
        applyTheme(root, 'system', true);
      };
      if (order === 'before') document.addEventListener('oriz-theme-change', supersede);
      const cleanup = initShellMenus(document);
      if (order === 'after') document.addEventListener('oriz-theme-change', supersede);
      document.addEventListener('oriz-theme-change', (event) => changes.push((event as CustomEvent<string>).detail));
      try {
        chooseTheme(document, 'dark');
        await finishThemeAction();
        expect(locks.request).not.toHaveBeenCalled();
        expect(window.localStorage.getItem('theme')).toBe('system');
        expect(changes).toEqual(['system']);
        expect(document.querySelector('[data-theme-choice="system"]')?.getAttribute('aria-pressed')).toBe('true');
        expect(document.querySelector('[data-oriz-theme-status]')?.textContent).toBe('Theme updated on this page.');
        setSystemDark(false);
        expect(root.style.colorScheme).toBe('light');
        setSystemDark(true);
        expect(root.style.colorScheme).toBe('dark');
      } finally {
        cleanup();
      }
    },
  );

  it('notifies same-tab consumers of header and cross-tab choices without recursive events', async () => {
    const { document, window } = fixture();
    const changes: string[] = [];
    document.addEventListener('oriz-theme-change', (event) => {
      changes.push((event as CustomEvent<string>).detail);
    });
    const cleanup = initShellMenus(document);
    try {
      chooseTheme(document, 'system');
      await finishThemeAction();
      expect(changes).toEqual(['system']);
      window.localStorage.setItem('theme', 'dark');
      window.dispatchEvent(new window.StorageEvent('storage', {
        key: 'theme', newValue: 'dark', storageArea: window.localStorage,
      }));
      expect(changes).toEqual(['system', 'dark']);
      expect(document.querySelector('[data-theme-choice="dark"]')?.getAttribute('aria-pressed')).toBe('true');
    } finally {
      cleanup();
    }
  });

  it('returns keyboard focus to the theme trigger after a choice closes its menu', () => {
    const { document, root } = fixture();
    const cleanup = initShellMenus(document);
    try {
      const dark = document.querySelector<HTMLButtonElement>('[data-theme-choice="dark"]');
      if (!dark) throw new Error('Missing theme choice in fixture');
      dark.focus();
      dark.click();
      expect(document.querySelector('details')?.open).toBe(false);
      expect(document.activeElement).toBe(document.querySelector('summary'));
      expect(dark.getAttribute('aria-pressed')).toBe('true');
      expect(root.style.colorScheme).toBe('dark');
    } finally {
      cleanup();
    }
  });

  it('announces a failed save while keeping the page-only choice', async () => {
    const { document, root, window } = fixture();
    window.localStorage.setItem('theme', 'light');
    const cleanup = initShellMenus(document);
    try {
      chooseTheme(document, 'dark');
      expect(root.style.colorScheme).toBe('dark');
      await finishThemeAction();
      expect(window.localStorage.getItem('theme')).toBe('light');
      expect(document.querySelector('[data-oriz-theme-status]')?.textContent).toBe(
        'Theme applied to this page only. The preference could not be saved. Try again.',
      );
    } finally {
      cleanup();
    }
  });

  it('does not let an older action overwrite or announce over a newer choice', async () => {
    const { document, root, window } = fixture();
    window.localStorage.setItem('theme', 'light');
    const locks = controlledLocks();
    const cleanup = initShellMenus(document);
    try {
      chooseTheme(document, 'dark');
      chooseTheme(document, 'light');
      locks.requests[1].finish(true);
      await finishThemeAction();
      expect(document.querySelector('[data-oriz-theme-status]')?.textContent).toBe('Theme preference saved.');
      locks.requests[0].finish(true);
      await finishThemeAction();
      expect(window.localStorage.getItem('theme')).toBe('light');
      expect(root.style.colorScheme).toBe('light');
      expect(document.querySelector('[data-oriz-theme-status]')?.textContent).toBe('Theme preference saved.');
    } finally {
      cleanup();
    }
  });

  it('adopts a cross-tab theme and invalidates an outstanding local choice', async () => {
    const { document, root, window } = fixture();
    const locks = controlledLocks();
    const cleanup = initShellMenus(document);
    try {
      chooseTheme(document, 'dark');
      window.localStorage.setItem('theme', 'light');
      window.dispatchEvent(
        new window.StorageEvent('storage', { key: 'theme', newValue: 'light', storageArea: window.localStorage }),
      );
      locks.requests[0].finish(true);
      await finishThemeAction();
      expect(window.localStorage.getItem('theme')).toBe('light');
      expect(root.style.colorScheme).toBe('light');
      expect(document.querySelector('[data-theme-choice="light"]')?.getAttribute('aria-pressed')).toBe('true');
      expect(document.querySelector('[data-oriz-theme-status]')?.textContent).toBe(
        'Theme preference updated in another tab.',
      );
    } finally {
      cleanup();
    }
  });

  it('cancels pending persistence and ignores late completion and events after cleanup', async () => {
    const { document, root, window } = fixture();
    window.localStorage.setItem('theme', 'light');
    const locks = controlledLocks();
    const cleanup = initShellMenus(document);
    chooseTheme(document, 'dark');
    const status = document.querySelector('[data-oriz-theme-status]');
    const pendingMessage = status?.textContent;
    cleanup();
    locks.requests[0].finish(true);
    await finishThemeAction();
    chooseTheme(document, 'light');
    window.dispatchEvent(
      new window.StorageEvent('storage', { key: 'theme', newValue: 'light', storageArea: window.localStorage }),
    );
    expect(window.localStorage.getItem('theme')).toBe('light');
    expect(root.style.colorScheme).toBe('dark');
    expect(status?.textContent).toBe(pendingMessage);
    expect(locks.requests).toHaveLength(1);
  });

  it('closes only shell menus with Escape and restores their trigger focus', () => {
    const { document, window } = fixture();
    const disclosure = document.createElement('details');
    disclosure.open = true;
    disclosure.innerHTML = '<summary>Reading section</summary><p>Still expanded</p>';
    document.body.append(disclosure);
    const cleanup = initShellMenus(document);
    try {
      document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }) as unknown as Event);
      expect(document.querySelector<HTMLDetailsElement>('details[data-oriz-menu]')?.open).toBe(false);
      expect(disclosure.open).toBe(true);
      expect(document.activeElement).toBe(document.querySelector('details[data-oriz-menu] summary'));
    } finally {
      cleanup();
    }
  });
});

describe('coordinated theme persistence', () => {
  it.each(['light', 'dark', 'system'] as const)('persists %s only under the shared exclusive lock', async (choice) => {
    const { window } = fixture();
    window.localStorage.setItem('theme', 'dark');
    const locks = controlledLocks();
    const saved = writeTheme(choice);
    expect(locks.requests[0].name).toBe('oriz-notes-write');
    expect(locks.requests[0].options).toEqual({ mode: 'exclusive', ifAvailable: true });
    locks.requests[0].finish(true);
    expect(await saved).toBe(true);
    expect(window.localStorage.getItem('theme')).toBe(choice);
  });

  it('compares the exact captured raw value before persisting', async () => {
    const { window } = fixture();
    window.localStorage.setItem('theme', 'old-invalid-choice');
    const locks = controlledLocks();
    const saved = writeTheme('dark');
    window.localStorage.setItem('theme', 'new-invalid-choice');
    locks.requests[0].finish(true);
    expect(await saved).toBe(false);
    expect(window.localStorage.getItem('theme')).toBe('new-invalid-choice');
  });

  it('does not write when another operation holds the shared lock', async () => {
    const { window } = fixture();
    window.localStorage.setItem('theme', 'light');
    const locks = controlledLocks();
    const saved = writeTheme('dark');
    locks.requests[0].finish(false);
    expect(await saved).toBe(false);
    expect(window.localStorage.getItem('theme')).toBe('light');
  });

  it('does not fall back to an unlocked write when Web Locks is unavailable', async () => {
    const { window } = fixture();
    window.localStorage.setItem('theme', 'light');
    expect(await writeTheme('dark')).toBe(false);
    expect(window.localStorage.getItem('theme')).toBe('light');
  });

  it('reports lock rejection without mutating storage', async () => {
    const { window } = fixture();
    window.localStorage.setItem('theme', 'light');
    const locks = controlledLocks();
    const saved = writeTheme('dark');
    locks.requests[0].fail(new Error('Lock denied'));
    expect(await saved).toBe(false);
    expect(window.localStorage.getItem('theme')).toBe('light');
  });

  it('reports blocked storage reads without requesting a write', async () => {
    fixture();
    const locks = controlledLocks();
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('Storage blocked');
      },
    });
    expect(await writeTheme('dark')).toBe(false);
    expect(locks.request).not.toHaveBeenCalled();
  });

  it.each(['dark', 'system'] as const)('reports blocked storage mutation for %s', async (choice) => {
    fixture();
    const locks = controlledLocks();
    const blocked = () => {
      throw new Error('Storage blocked');
    };
    vi.stubGlobal('localStorage', { getItem: () => 'light', setItem: blocked, removeItem: blocked });
    const saved = writeTheme(choice);
    locks.requests[0].finish(true);
    expect(await saved).toBe(false);
  });
});
