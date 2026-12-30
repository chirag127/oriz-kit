// @vitest-environment happy-dom
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type NavGroup,
  type PagefindModule,
  preloadTooltips,
  SearchPalette,
  SiteShell,
  ThemeToggle,
} from '../src/index.js';

// Tooltips load in their own chunk after hydration; load them up front so every test sees the wired triggers.
beforeAll(async () => {
  await preloadTooltips();
});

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

  it('names the header search button by its visible label, so the Ctrl K hint never causes a name mismatch', async () => {
    mockViewportWidth(1280);
    await React.act(async () => {
      root.render(
        <SiteShell brand={{ name: 'Oriz' }} search={{ label: 'Search dev tools...' }}>
          <p>Page</p>
        </SiteShell>,
      );
    });

    const button = container.querySelector<HTMLButtonElement>('header search button');
    expect(button).not.toBeNull();
    // axe label-content-name-mismatch (WCAG 2.5.3) applies to aria-label; the name comes from the content instead.
    expect(button?.hasAttribute('aria-label')).toBe(false);
    expect(button?.getAttribute('aria-keyshortcuts')).toBe('Control+K Meta+K');
    // The label stays in the accessible name on phones too (screen-reader only below md).
    const label = button?.querySelector('[data-slot="search-label"]');
    expect(label?.textContent).toBe('Search dev tools...');
    expect(label?.className).toContain('sr-only');
    expect(label?.className).toContain('md:not-sr-only');
    // md:not-sr-only resets white-space and overflow, so a long label wrapped to two lines.
    // md:truncate (emitted after it) restores one line with an ellipsis.
    expect(label?.className).toContain('md:truncate');
    // The shortcut hint is visual only.
    expect(button?.querySelector('kbd')?.closest('[aria-hidden="true"]')).not.toBeNull();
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

  describe('collapsible desktop sidebar', () => {
    const NAV = {
      label: 'Tools',
      items: [{ title: 'Home', href: '/' }],
      groups: GROUPS,
      bottomItems: [{ title: 'Help', href: '/help/' }],
    };

    async function renderShell(props: Partial<React.ComponentProps<typeof SiteShell>> = {}): Promise<void> {
      mockViewportWidth(1280);
      await React.act(async () => {
        root.render(
          <SiteShell brand={{ name: 'Oriz' }} nav={NAV} currentPath="/pdf/merge/" search={false} {...props}>
            <p>Page</p>
          </SiteShell>,
        );
      });
    }

    function sidebar(): HTMLElement {
      const el = container.querySelector<HTMLElement>('aside[data-slot="site-sidebar"]');
      if (!el) throw new Error('sidebar not rendered');
      return el;
    }

    function toggleButton(): HTMLButtonElement | null {
      return container.querySelector<HTMLButtonElement>(
        'aside button[aria-label="Collapse sidebar"], aside button[aria-label="Expand sidebar"]',
      );
    }

    async function wait(ms: number): Promise<void> {
      await React.act(async () => {
        await new Promise((resolve) => setTimeout(resolve, ms));
      });
    }

    function expectNoStickyOrFixed(): void {
      for (const el of Array.from(container.querySelectorAll<HTMLElement>('[class]'))) {
        const classes = el.className.split(/\s+/);
        expect(classes).not.toContain('sticky');
        expect(classes).not.toContain('fixed');
        expect(classes).not.toContain('h-svh');
        expect(classes.some((c) => c.startsWith('top-'))).toBe(false);
      }
    }

    it('collapses and expands from the toggle and sets aria-expanded, aria-controls and data-state', async () => {
      await renderShell();

      const aside = sidebar();
      const button = toggleButton();
      expect(aside.getAttribute('data-state')).toBe('expanded');
      expect(aside.className).toContain('w-64');
      expect(button?.getAttribute('aria-label')).toBe('Collapse sidebar');
      expect(button?.getAttribute('aria-expanded')).toBe('true');
      expect(button?.getAttribute('aria-controls')).toBe(aside.id);
      expect(aside.id).not.toBe('');

      await React.act(async () => {
        button?.click();
      });
      expect(aside.getAttribute('data-state')).toBe('collapsed');
      expect(aside.className).toContain('w-14');
      expect(aside.className).not.toContain('w-64');
      expect(button?.getAttribute('aria-label')).toBe('Expand sidebar');
      expect(button?.getAttribute('aria-expanded')).toBe('false');
      // Icons only: labels stay as accessible names but are visually hidden, group items are hidden.
      const home = aside.querySelector('a[href="/"]');
      expect(home?.querySelector('.sr-only')?.textContent).toBe('Home');
      expect(aside.querySelector('[data-slot="collapsible-content"]')?.className).toContain('hidden');
      expectNoStickyOrFixed();

      await React.act(async () => {
        button?.click();
      });
      expect(aside.getAttribute('data-state')).toBe('expanded');
      expect(button?.getAttribute('aria-expanded')).toBe('true');
      expect(home?.querySelector('.sr-only')).toBeNull();
    });

    it('persists the collapsed state to localStorage and restores it on a new render', async () => {
      await renderShell();
      expect(window.localStorage.getItem('oriz:sidebar-collapsed')).toBeNull();

      await React.act(async () => {
        toggleButton()?.click();
      });
      expect(window.localStorage.getItem('oriz:sidebar-collapsed')).toBe('true');

      // A fresh mount reads the stored value after mount.
      await React.act(async () => {
        root.unmount();
      });
      root = createRoot(container);
      await renderShell();
      expect(sidebar().getAttribute('data-state')).toBe('collapsed');

      await React.act(async () => {
        toggleButton()?.click();
      });
      expect(window.localStorage.getItem('oriz:sidebar-collapsed')).toBe('false');
    });

    it('survives storage that throws, honours defaultSidebarCollapsed and hides the toggle when not collapsible', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      await renderShell({ defaultSidebarCollapsed: true });
      expect(sidebar().getAttribute('data-state')).toBe('collapsed');
      await React.act(async () => {
        toggleButton()?.click();
      });
      expect(sidebar().getAttribute('data-state')).toBe('expanded');

      vi.restoreAllMocks();
      window.localStorage.setItem('oriz:sidebar-collapsed', 'true');
      await renderShell({ collapsible: false });
      expect(toggleButton()).toBeNull();
      expect(sidebar().getAttribute('data-state')).toBe('expanded');
      expect(sidebar().className).toContain('w-64');
    });

    it('peeks open on hover after the intent delay without reflowing the content, and closes on mouseleave', async () => {
      window.localStorage.setItem('oriz:sidebar-collapsed', 'true');
      await renderShell();
      const aside = sidebar();
      const panel = aside.querySelector<HTMLElement>('[data-slot="site-sidebar-panel"]');
      expect(aside.getAttribute('data-state')).toBe('collapsed');
      expect(aside.hasAttribute('data-peek')).toBe(false);

      await React.act(async () => {
        aside.dispatchEvent(new MouseEvent('mouseenter'));
      });
      await wait(60);
      expect(aside.hasAttribute('data-peek')).toBe(false);
      await wait(150);
      expect(aside.getAttribute('data-peek')).toBe('true');
      // The aside keeps its rail footprint; the expanded panel overlays the content.
      expect(aside.className).toContain('w-14');
      expect(aside.className).toContain('relative');
      expect(panel?.className).toContain('absolute');
      expect(panel?.className).toContain('w-64');
      expect(aside.querySelector('a[href="/"] .sr-only')).toBeNull();
      expectNoStickyOrFixed();

      await React.act(async () => {
        aside.dispatchEvent(new MouseEvent('mouseleave'));
      });
      expect(aside.hasAttribute('data-peek')).toBe(false);
      expect(panel?.className).not.toContain('absolute');

      // A quick pass (leave before the delay) never peeks.
      await React.act(async () => {
        aside.dispatchEvent(new MouseEvent('mouseenter'));
      });
      await React.act(async () => {
        aside.dispatchEvent(new MouseEvent('mouseleave'));
      });
      await wait(200);
      expect(aside.hasAttribute('data-peek')).toBe(false);
    });

    it('peeks open on keyboard focus within and closes when focus leaves or on Escape', async () => {
      window.localStorage.setItem('oriz:sidebar-collapsed', 'true');
      await renderShell();
      const aside = sidebar();
      const link = aside.querySelector<HTMLAnchorElement>('a[href="/"]');
      const help = aside.querySelector<HTMLAnchorElement>('a[href="/help/"]');

      await React.act(async () => {
        link?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      });
      expect(aside.getAttribute('data-peek')).toBe('true');

      // Moving focus inside the sidebar keeps it open.
      await React.act(async () => {
        link?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: help }));
      });
      expect(aside.getAttribute('data-peek')).toBe('true');

      await React.act(async () => {
        help?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));
      });
      expect(aside.hasAttribute('data-peek')).toBe(false);

      await React.act(async () => {
        link?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      });
      expect(aside.getAttribute('data-peek')).toBe('true');
      await React.act(async () => {
        link?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      });
      expect(aside.hasAttribute('data-peek')).toBe(false);
    });

    it('wires Base UI tooltips on rail links and group triggers only while collapsed, and on header icon buttons', async () => {
      await renderShell();
      const aside = sidebar();
      const home = aside.querySelector<HTMLAnchorElement>('a[href="/"]');
      const groupTrigger = aside.querySelector<HTMLButtonElement>(
        `button[aria-expanded]:not([aria-controls="${aside.id}"])`,
      );

      // Expanded: the trigger wiring is present but disabled.
      expect(home?.hasAttribute('data-trigger-disabled')).toBe(true);
      expect(home?.hasAttribute('data-base-ui-tooltip-trigger')).toBe(false);

      await React.act(async () => {
        toggleButton()?.click();
      });
      // Collapsed: live tooltip triggers that keep their accessible names.
      expect(home?.hasAttribute('data-base-ui-tooltip-trigger')).toBe(true);
      expect(home?.hasAttribute('data-trigger-disabled')).toBe(false);
      expect(home?.querySelector('.sr-only')?.textContent).toBe('Home');
      // The first-letter fallback icon is decorative.
      expect(home?.querySelector('[aria-hidden="true"]')?.textContent).toBe('H');
      expect(groupTrigger?.hasAttribute('data-base-ui-tooltip-trigger')).toBe(true);
      expect(groupTrigger?.textContent).toContain('PDF');
      // The link is still the same element (no remount) and still a link.
      expect(aside.querySelector('a[href="/"]')).toBe(home);

      // Header icon buttons carry label tooltips.
      const gear = container.querySelector('header a[href="https://oriz.in/settings/"]');
      expect(gear?.hasAttribute('data-base-ui-tooltip-trigger')).toBe(true);
      const theme = container.querySelector('header button[aria-label^="Switch to"]');
      expect(theme?.hasAttribute('data-base-ui-tooltip-trigger')).toBe(true);
      expect(
        container.querySelector('header button[aria-label="Open menu"]')?.hasAttribute('data-base-ui-tooltip-trigger'),
      ).toBe(true);
    });

    it('uses reduced-motion safe classes and ships a prefers-reduced-motion rule', async () => {
      await renderShell();
      const aside = sidebar();
      expect(aside.className).toContain('transition-[width]');
      expect(aside.className).toContain('duration-200');
      expect(aside.className).toContain('motion-reduce:transition-none');
      const chevron = aside.querySelector('[data-slot="collapsible-trigger"] svg');
      expect(chevron?.getAttribute('class')).toContain('group-data-[state=open]/collapsible:rotate-90');
      expect(chevron?.getAttribute('class')).toContain('motion-reduce:transition-none');
      for (const link of Array.from(aside.querySelectorAll('a'))) {
        expect(link.className).toContain('motion-reduce:transition-none');
        expect(link.className).toContain('hover:bg-sidebar-accent');
        expect(link.className).toContain('focus-visible:bg-sidebar-accent');
      }

      const { readFileSync } = await import('node:fs');
      const { join } = await import('node:path');
      const css = readFileSync(join(process.cwd(), 'src', 'theme.css'), 'utf8');
      expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
      expect(css).toContain('[data-slot="site-sidebar"]');
      expect(css).toContain('[data-slot="tooltip-content"]');
    });
  });

  it.each([
    [null, false],
    ['invalid', false],
    ['light', false],
    ['dark', true],
    ['system', true],
  ])('initializes the toggle from %s on a dark system without writing', async (stored, expectedDark) => {
    mockViewportWidth(1280);
    vi.mocked(window.matchMedia).mockImplementation((query) => ({
      matches: query === '(prefers-color-scheme: dark)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as unknown as MediaQueryList);
    if (stored !== null) window.localStorage.setItem('theme', stored);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    await React.act(async () => { root.render(<ThemeToggle />); });
    expect(document.documentElement.classList.contains('dark')).toBe(expectedDark);
    expect(setItem).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('theme')).toBe(stored);
  });

  it('follows a saved system choice until the user toggles explicitly', async () => {
    window.localStorage.setItem('theme', 'system');
    let onChange: ((event: MediaQueryListEvent) => void) | undefined;
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => { onChange = listener; },
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);
    await React.act(async () => { root.render(<ThemeToggle />); });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    await React.act(async () => { onChange?.({ matches: false } as MediaQueryListEvent); });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    await React.act(async () => { container.querySelector('button')?.click(); });
    expect(window.localStorage.getItem('theme')).toBe('dark');
    await React.act(async () => { onChange?.({ matches: false } as MediaQueryListEvent); });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('keeps the toggle usable when storage is blocked on a dark system', async () => {
    mockViewportWidth(1280);
    vi.mocked(window.matchMedia).mockReturnValue({ matches: true } as MediaQueryList);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    await React.act(async () => { root.render(<ThemeToggle />); });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    await React.act(async () => { container.querySelector('button')?.click(); });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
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
