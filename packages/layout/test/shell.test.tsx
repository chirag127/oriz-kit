// @vitest-environment happy-dom
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type NavGroup, type PagefindModule, SearchPalette, SiteShell, ThemeToggle } from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const GROUPS: NavGroup[] = [
  {
    title: 'PDF',
    hub: { title: 'All PDF tools', href: '/pdf/' },
    items: [
      { title: 'Merge PDF', href: '/pdf/merge/' },
      { title: 'Split PDF', href: '/pdf/split/' },
    ],
  },
  {
    title: 'Images',
    hub: { title: 'All Image tools', href: '/images/' },
    items: [{ title: 'Resize', href: '/images/resize/' }],
  },
];

function mockViewportWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('max-width: 1023px') ? width < 1024 : false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  );
}

function PaletteHarness({
  loadPagefind,
  onNavigate,
}: {
  loadPagefind: () => Promise<PagefindModule>;
  onNavigate: (url: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <SearchPalette
      open={open}
      onOpenChange={setOpen}
      loadPagefind={loadPagefind}
      fallbackItems={[{ title: 'Merge PDF', href: '/pdf/merge/' }]}
      onNavigate={onNavigate}
      debounceMs={0}
    />
  );
}

async function flush(): Promise<void> {
  await React.act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

describe('SiteShell, ThemeToggle and lazy SearchPalette', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    document.documentElement.classList.remove('dark');
    window.localStorage.clear();
    // cmdk uses ResizeObserver and scrollIntoView in its dialog list.
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(async () => {
    await React.act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('renders a non-sticky header with sections, a grouped sidebar, breadcrumbs, footer and max-w-5xl main without loading Pagefind', async () => {
    mockViewportWidth(1280);
    const loadPagefind = vi.fn<() => Promise<PagefindModule>>();

    await React.act(async () => {
      root.render(
        <SiteShell
          brand={{ name: 'Oriz', href: '/' }}
          nav={{
            label: 'Tools',
            items: [{ title: 'Home', href: '/' }],
            groups: GROUPS,
            bottomItems: [{ title: 'Help', href: '/help/' }],
          }}
          currentPath="/pdf/merge/"
          breadcrumbs={[{ title: 'Oriz', href: '/' }, { title: 'PDF', href: '/pdf/' }, { title: 'Merge PDF' }]}
          footer={{
            brandName: 'Oriz',
            tagline: 'Free browser tools.',
            columns: [{ title: 'Tools', items: [{ title: 'PDF', href: '/pdf/' }] }],
          }}
          search={{ loadPagefind, label: 'Search tools...' }}
        >
          <h1>Merge PDF</h1>
        </SiteShell>,
      );
    });

    // Skip link, header, sidebar nav, breadcrumbs, main and footer landmarks exist.
    expect(container.querySelector('a[href="#main-content"]')?.textContent).toBe('Skip to main content');
    expect(container.querySelector('header')).not.toBeNull();
    expect(container.querySelector('nav[aria-label="Tools"]')).not.toBeNull();
    expect(container.querySelector('nav[aria-label="Breadcrumb"]')?.textContent).toContain('Merge PDF');
    expect(container.querySelector('footer')?.textContent).toContain('Free browser tools.');

    // Header shows the global oriz.in sections; the sidebar shows the app's own groups.
    const sections = Array.from(container.querySelectorAll('header nav[aria-label="Sections"] a')).map(
      (a) => a.textContent,
    );
    expect(sections).toEqual(['Tools', 'Blog', 'Data', 'Cards', 'Help']);

    // A gear link to the shared AI and account settings sits right before the theme toggle.
    const gear = container.querySelector('header a[href="https://oriz.in/settings/"]');
    expect(gear?.textContent).toBe('Settings');
    expect(gear?.nextElementSibling?.getAttribute('aria-label')).toMatch(/^Switch to (dark|light) mode$/);
    const sidebar = container.querySelector('aside[data-slot="site-sidebar"]');
    expect(sidebar?.className).toContain('w-64');
    expect(sidebar?.className).toContain('lg:block');
    expect(sidebar?.querySelector('header')).toBeNull();
    expect(container.querySelector('header')?.textContent).not.toContain('Merge PDF');

    // Nothing in the shell is sticky, fixed or locked to the viewport height (the skip link uses focus:fixed only).
    for (const el of Array.from(container.querySelectorAll<HTMLElement>('[class]'))) {
      const classes = el.className.split(/\s+/);
      expect(classes).not.toContain('sticky');
      expect(classes).not.toContain('fixed');
      expect(classes).not.toContain('h-svh');
      expect(classes.some((c) => c.startsWith('top-'))).toBe(false);
    }

    // Content column is max-w-5xl (1024px).
    expect(container.querySelector('main .max-w-5xl')).not.toBeNull();

    // Active link is marked and its group is open while inactive group is closed.
    const activeLink = container.querySelector('a[aria-current="page"]');
    expect(activeLink?.getAttribute('href')).toBe('/pdf/merge/');
    const triggers = Array.from(container.querySelectorAll('nav[aria-label="Tools"] button[aria-expanded]'));
    expect(triggers[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(triggers[1]?.getAttribute('aria-expanded')).toBe('false');

    // Pagefind was NOT loaded while search stayed closed.
    expect(loadPagefind).not.toHaveBeenCalled();
  });

  it('opens the sidebar drawer from the header menu button on phones and closes it on navigation', async () => {
    mockViewportWidth(390);

    await React.act(async () => {
      root.render(
        <SiteShell
          brand={{ name: 'Oriz' }}
          nav={{ label: 'Tools', groups: GROUPS }}
          currentPath="/pdf/merge/"
          search={false}
        >
          <p>Phone view</p>
        </SiteShell>,
      );
    });

    const trigger = container.querySelector('header button[aria-label="Open menu"]') as HTMLButtonElement | null;
    expect(trigger).not.toBeNull();
    expect(trigger?.className).toContain('lg:hidden');
    expect(trigger?.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('[data-slot="site-drawer"]')).toBeNull();

    await React.act(async () => {
      trigger?.click();
    });

    const drawer = document.querySelector('[data-slot="site-drawer"]') as HTMLElement | null;
    expect(drawer).not.toBeNull();
    expect(trigger?.getAttribute('aria-expanded')).toBe('true');
    // The drawer holds the app nav (active group open) and the global sections.
    expect(drawer?.querySelector('nav[aria-label="Tools"] a[aria-current="page"]')?.getAttribute('href')).toBe(
      '/pdf/merge/',
    );
    expect(drawer?.querySelector('nav[aria-label="Sections"]')?.textContent).toContain('Cards');

    const link = drawer?.querySelector('a[href="/pdf/split/"]') as HTMLAnchorElement | null;
    await React.act(async () => {
      link?.addEventListener('click', (event) => event.preventDefault(), { once: true });
      link?.click();
    });
    await flush();
    expect(trigger?.getAttribute('aria-expanded')).toBe('false');
  });

  it('skips the sidebar when no nav is given and hides header sections when sections is empty', async () => {
    mockViewportWidth(1280);

    await React.act(async () => {
      root.render(
        <SiteShell brand={{ name: 'Oriz' }} sections={[]} settingsHref={false} search={false}>
          <p>Plain page</p>
        </SiteShell>,
      );
    });

    expect(container.querySelector('header a[href$="/settings/"]')).toBeNull();

    expect(container.querySelector('aside[data-slot="site-sidebar"]')).toBeNull();
    expect(container.querySelector('nav[aria-label="Sections"]')).toBeNull();
    expect(container.querySelector('button[aria-label="Open menu"]')).toBeNull();
    expect(container.querySelector('main')?.textContent).toContain('Plain page');
  });

  it('loads Pagefind lazily on Ctrl+K, queries debouncedSearch, and navigates on selection', async () => {
    mockViewportWidth(1280);
    const debouncedSearch = vi.fn(async (q: string) => ({
      results: [
        {
          id: '1',
          data: async () => ({
            url: '/pdf/merge/',
            excerpt: `Matched <mark>${q}</mark>`,
            meta: { title: 'Merge PDF' },
          }),
        },
      ],
    }));
    const loadPagefind = vi.fn(
      async (): Promise<PagefindModule> => ({
        search: vi.fn(async () => ({ results: [] })),
        debouncedSearch,
      }),
    );
    const onNavigate = vi.fn();

    await React.act(async () => {
      root.render(<PaletteHarness loadPagefind={loadPagefind} onNavigate={onNavigate} />);
    });

    expect(loadPagefind).not.toHaveBeenCalled();

    // Open with Ctrl+K.
    await React.act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    });
    // The dialog chunk is loaded with React.lazy, so wait for it and for Pagefind.
    await vi.waitFor(
      async () => {
        await flush();
        expect(loadPagefind).toHaveBeenCalledTimes(1);
        expect(document.querySelector('[data-slot="command-input"]')).not.toBeNull();
      },
      { timeout: 10000, interval: 50 },
    );

    const input = document.querySelector('[data-slot="command-input"]') as HTMLInputElement | null;
    expect(input).not.toBeNull();

    await React.act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, 'merge');
      input?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await vi.waitFor(
      async () => {
        await flush();
        expect(debouncedSearch).toHaveBeenCalledWith('merge', undefined, 0);
        expect(document.querySelector('[data-slot="command-item"]')?.textContent).toContain('Matched merge');
      },
      { timeout: 5000, interval: 50 },
    );
    const item = document.querySelector('[data-slot="command-item"]') as HTMLElement | null;
    expect(item?.textContent).toContain('Merge PDF');
    expect(item?.textContent).toContain('Matched merge');

    await React.act(async () => {
      item?.click();
    });
    expect(onNavigate).toHaveBeenCalledWith('/pdf/merge/');
  });

  it('toggles dark class and persists to localStorage', async () => {
    mockViewportWidth(1280);
    await React.act(async () => {
      root.render(<ThemeToggle />);
    });

    const button = container.querySelector('button') as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    await React.act(async () => {
      button?.click();
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('theme')).toBe('dark');

    await React.act(async () => {
      button?.click();
    });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem('theme')).toBe('light');
  });
});
