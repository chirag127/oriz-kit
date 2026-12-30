// @vitest-environment happy-dom
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteShell } from '../src/components/site-shell.js';
import { preloadTooltips } from '../src/components/lazy-tooltip.js';

// Test a hydrated opener, not the lazy-tooltip wrapper's initial DOM replacement.
beforeAll(async () => {
  await preloadTooltips();
});

let root: Root;
let container: HTMLDivElement;
async function renderShell(currentPath = '/start/', href = '/destination/') {
  await React.act(async () => {
    root.render(
      <SiteShell
        brand={{ name: 'Drawer fixture' }}
        search={false}
        showThemeToggle={false}
        sections={[]}
        currentPath={currentPath}
        settingsHref={false}
        headerActions={
          <button type="button" id="manual-focus">
            Another action
          </button>
        }
        nav={{ items: [{ title: 'Destination', href }] }}
      >
        <h1 id="destination" key={currentPath}>
          {currentPath === '/start/' ? 'Start' : 'Destination'}
        </h1>
      </SiteShell>,
    );
  });
}
async function settle() {
  await React.act(async () => {
    await vi.runOnlyPendingTimersAsync();
  });
  // Radix closes its focus scope on a timer; destination focus follows on the next frame.
  await React.act(async () => {
    await vi.advanceTimersToNextFrame();
  });
}
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  window.history.replaceState({}, '', '/start/');
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: query.includes('max-width'),
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await renderShell();
});
afterEach(async () => {
  await React.act(async () => {
    root.unmount();
  });
  await settle();
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function openDrawer() {
  const opener = container.querySelector<HTMLButtonElement>('button[aria-label="Open menu"]')!;
  await React.act(async () => {
    opener.click();
  });
  expect(document.querySelector('[data-slot="site-drawer"]')).not.toBeNull();
  return opener;
}
async function escapeDrawer() {
  await React.act(async () => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
  });
  await settle();
}
async function activateDestination() {
  const link = document.querySelector<HTMLAnchorElement>('[data-slot="site-drawer"] a')!;
  // The fixture router commits separately, as Next can do before or after sheet teardown.
  link.addEventListener('click', (event) => {
    event.preventDefault();
  });
  await React.act(async () => {
    link.click();
  });
}

describe('mobile drawer focus restoration', () => {
  it.each(['Escape', 'Close'])('returns to the exact opener after %s dismissal', async (dismissal) => {
    const opener = await openDrawer();
    if (dismissal === 'Escape') await escapeDrawer();
    else {
      await React.act(async () => {
        document.querySelector<HTMLButtonElement>('[data-slot="site-drawer"] button')!.click();
      });
      await settle();
    }
    expect(document.querySelector('[data-slot="site-drawer"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('uses its main landmark when the opener disconnected during dismissal', async () => {
    const opener = await openDrawer();
    opener.remove();
    await escapeDrawer();
    expect(document.activeElement).toBe(container.querySelector('main'));
  });

  it.each(['before', 'after'])(
    'focuses committed destination when the route renders %s sheet close',
    async (ordering) => {
      const opener = await openDrawer();
      await activateDestination();
      if (ordering === 'after') {
        await settle();
        expect(document.activeElement).not.toBe(opener);
        expect(document.activeElement).not.toBe(container.querySelector('main'));
      }
      await renderShell('/destination/');
      await settle();
      expect(document.querySelector('[data-slot="site-drawer"]')).toBeNull();
      expect(container.querySelector('h1')?.textContent).toBe('Destination');
      expect(document.activeElement).toBe(container.querySelector('main'));
    },
  );

  it('retains focus already placed by the router at the destination', async () => {
    await openDrawer();
    await activateDestination();
    await renderShell('/destination/');
    const destination = container.querySelector<HTMLElement>('#destination')!;
    destination.tabIndex = -1;
    destination.focus();
    await settle();
    expect(document.activeElement).toBe(destination);
  });

  it.each(['/start/', '#destination'])(
    'focuses same-page destination for %s without a pathname commit',
    async (href) => {
      await renderShell('/start/', href);
      await openDrawer();
      await activateDestination();
      await settle();
      expect(document.activeElement).toBe(container.querySelector(href.startsWith('#') ? href : 'main'));
    },
  );

  it.each(['before', 'after'])(
    'focuses main for a query-only navigation committed %s sheet close',
    async (ordering) => {
      const href = '/start/?filter=active';
      await renderShell('/start/', href);
      const opener = await openDrawer();
      await activateDestination();
      if (ordering === 'after') await settle();
      window.history.pushState({}, '', href);
      // usePathname remains /start/ when the query changes.
      await renderShell('/start/', href);
      await settle();
      expect(window.location.search).toBe('?filter=active');
      expect(document.querySelector('[data-slot="site-drawer"]')).toBeNull();
      expect(document.activeElement).not.toBe(opener);
      expect(document.activeElement).toBe(container.querySelector('main'));
    },
  );

  it('does not override a manually focused control while the route is pending', async () => {
    await openDrawer();
    await activateDestination();
    await settle();
    const manual = container.querySelector<HTMLButtonElement>('#manual-focus')!;
    manual.focus();
    await renderShell('/destination/');
    await settle();
    expect(document.activeElement).toBe(manual);
  });
});
