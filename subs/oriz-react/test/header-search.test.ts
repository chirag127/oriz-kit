// @vitest-environment happy-dom
import type * as React from 'react';
import type { Root } from 'react-dom/client';
import type { OrizHeader } from '../src/header.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let act: typeof React.act;
let createElement: typeof React.createElement;
let root: Root;
let Header: typeof OrizHeader;
let release: () => void;
let unmounted: boolean;

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const { promise: gate, resolve } = Promise.withResolvers<void>();
  release = resolve;
  vi.doMock('@chirag127/oriz-search', async (importOriginal) => {
    await gate;
    return importOriginal();
  });
  // Reload the module graph so each test exercises a fresh, deliberately delayed lazy chunk.
  ({ act, createElement } = await import('react'));
  const { createRoot } = await import('react-dom/client');
  ({ OrizHeader: Header } = await import('../src/header.js'));
  document.body.innerHTML = '<input aria-label="Previous focus"><div id="mount"></div>';
  root = createRoot(document.getElementById('mount')!);
  unmounted = false;
});
afterEach(async () => {
  release();
  if (!unmounted) await act(async () => root.unmount());
  await act(async () => { await vi.runOnlyPendingTimersAsync(); });
  vi.doUnmock('@chirag127/oriz-search');
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});
async function mount(search = true) {
  await act(async () => root.render(createElement(Header, {
    name: 'Video', homeHref: '/tools/video/', search,
    nav: [{ label: 'Trim', href: '/tools/video/trim/' }],
  })));
}
async function resolveChunk() {
  await act(async () => {
    release();
    await import('@chirag127/oriz-search');
  });
}
const opener = () => document.querySelector<HTMLButtonElement>('[data-oriz-palette-open]')!;
const dialog = () => document.querySelector('[role="dialog"]');
async function key(key: string, metaKey = false) {
  await act(async () => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', {
      key, ctrlKey: key === 'k' && !metaKey, metaKey, bubbles: true, cancelable: true,
    }));
  });
  await act(async () => { await vi.runOnlyPendingTimersAsync(); });
}

it('retains the first pointer action through a delayed chunk and Escape restores that opener', async () => {
  await mount();
  const button = opener();
  await act(async () => button.click());
  expect(dialog()).toBeNull();
  await resolveChunk();
  expect(dialog()?.textContent).toContain('Trim');
  await key('Escape');
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(button);
});

it.each(['external', 'actions'])('retains a delayed %s opener and restores its exact focus', async (location) => {
  const action = createElement('button', { 'data-oriz-palette-open': '', id: 'custom-search' }, createElement('span', null, 'Find'));
  if (location === 'external') {
    const button = document.createElement('button');
    button.id = 'custom-search';
    button.setAttribute('data-oriz-palette-open', '');
    button.innerHTML = '<span>Find</span>';
    document.body.append(button);
    await mount();
  } else {
    await act(async () => root.render(createElement(Header, {
      name: 'Video', homeHref: '/tools/video/', actions: action,
      nav: [{ label: 'Trim', href: '/tools/video/trim/' }],
    })));
  }
  const button = document.getElementById('custom-search')!;
  await act(async () => button.querySelector('span')!.click());
  expect(dialog()).toBeNull();
  await resolveChunk();
  expect(dialog()?.textContent).toContain('Trim');
  await key('Escape');
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(button);
});

it.each([false, true])('retains the first shortcut, toggles only once and restores prior focus (meta=%s)', async (meta) => {
  await mount();
  const previous = document.querySelector<HTMLInputElement>('input')!;
  previous.focus();
  await key('k', meta);
  expect(dialog()).toBeNull();
  await resolveChunk();
  expect(dialog()).not.toBeNull();
  await key('k', meta);
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(previous);
  await key('k', meta);
  expect(dialog()).not.toBeNull();
  await key('Escape');
  expect(document.activeElement).toBe(previous);
});

it.each(['k', 'Escape'])('cancels pending opening with %s before the chunk resolves', async (cancel) => {
  await mount();
  const previous = document.querySelector<HTMLInputElement>('input')!;
  previous.focus();
  await key('k');
  await key(cancel);
  await resolveChunk();
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(previous);
});

it('does not intercept shortcuts when search is disabled', async () => {
  await mount(false);
  expect(opener()).toBeNull();
  const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true });
  document.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
  await resolveChunk();
  expect(dialog()).toBeNull();
});

it('drops pending intent and shortcut listeners when unmounted before loading completes', async () => {
  await mount();
  await act(async () => opener().click());
  await act(async () => root.unmount());
  unmounted = true;
  await resolveChunk();
  expect(dialog()).toBeNull();
  const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true });
  document.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
});
