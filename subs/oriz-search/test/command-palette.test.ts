// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrizCommandPalette } from '../src/command-palette.js';

let root: Root;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  document.body.innerHTML = '<input aria-label="Previous focus"><button data-oriz-palette-open id="first"><span>Search</span></button><button data-oriz-palette-open id="fallback">Other search</button><div id="mount"></div>';
  root = createRoot(document.getElementById('mount')!);
  await act(async () => { root.render(createElement(OrizCommandPalette, { items: [] })); });
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  await act(async () => { await vi.runOnlyPendingTimersAsync(); });
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('lets a controlled host own shortcuts and restores its supplied focus target on close', async () => {
  const previous = document.querySelector<HTMLInputElement>('input')!;
  const onOpenChange = vi.fn();
  await act(async () => {
    root.render(createElement(OrizCommandPalette, {
      items: [], open: true, onOpenChange, returnFocusTarget: previous,
    }));
  });
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
  });
  expect(onOpenChange).not.toHaveBeenCalled();
  await dismiss();
  expect(onOpenChange).toHaveBeenCalledWith(false);
  await act(async () => {
    root.render(createElement(OrizCommandPalette, {
      items: [], open: false, onOpenChange, returnFocusTarget: previous,
    }));
  });
  await act(async () => { await vi.runOnlyPendingTimersAsync(); });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(previous);
});

const opener = () => document.getElementById('first')!;
const shortcut = () => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
async function dismiss(key = 'Escape') {
  await act(async () => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
  await act(async () => { await vi.runOnlyPendingTimersAsync(); });
}

async function setQuery(value: string) {
  await act(async () => {
    const input = document.querySelector<HTMLInputElement>('[role="combobox"]')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function enterQuery(value: string) {
  await setQuery(value);
  await act(async () => { await vi.advanceTimersByTimeAsync(151); });
}

async function pressEnter() {
  await act(async () => {
    document.querySelector<HTMLInputElement>('[role="combobox"]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
  });
}

describe('site-owned indexed search', () => {
  it('uses a custom loader without a bundle path and navigates to its configured result', async () => {
    const search = vi.fn(async () => ({ results: [{ data: async () => ({ url: '/blog/tech/privacy/', meta: { title: 'Privacy guide' } }) }] }));
    const loadPagefind = vi.fn(async () => ({ search }));
    const onNavigate = vi.fn();
    await act(async () => {
      root.render(createElement(OrizCommandPalette, { items: [], loadPagefind, onNavigate }));
    });
    await act(async () => { opener().click(); });
    await enterQuery('privacy');
    expect(loadPagefind).toHaveBeenCalledOnce();
    expect(search).toHaveBeenCalledWith('privacy');
    const option = document.querySelector<HTMLElement>('[role="option"]')!;
    expect(option.textContent).toContain('Privacy guide');
    await act(async () => { option.click(); });
    expect(onNavigate).toHaveBeenCalledWith('/blog/tech/privacy/');
  });

  it('cannot select the previous query while the next query debounces or remains in flight', async () => {
    const { promise, resolve: finish } = Promise.withResolvers<{ results: { data: () => Promise<{ url: string; meta: { title: string } }> }[] }>();
    const search = vi.fn((query: string) => query === 'privacy'
      ? Promise.resolve({ results: [{ data: async () => ({ url: '/manual/privacy/', meta: { title: 'Privacy guide' } }) }] })
      : promise);
    const loadPagefind = vi.fn(async () => ({ search }));
    const onNavigate = vi.fn();
    await act(async () => { root.render(createElement(OrizCommandPalette, { items: [], loadPagefind, onNavigate })); });
    await act(async () => { opener().click(); });
    await enterQuery('privacy');
    expect(document.querySelector('[role="option"]')?.textContent).toContain('Privacy guide');

    await setQuery('security');
    expect(document.querySelector('[role="option"]')).toBeNull();
    await pressEnter();
    expect(onNavigate).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(search).toHaveBeenCalledTimes(1);

    await act(async () => { await vi.advanceTimersByTimeAsync(151); });
    expect(search).toHaveBeenLastCalledWith('security');
    await pressEnter();
    expect(onNavigate).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    await act(async () => {
      finish({ results: [{ data: async () => ({ url: '/manual/security/', meta: { title: 'Security guide' } }) }] });
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(20); });
    expect(document.querySelector('[role="option"]')?.textContent).toContain('Security guide');
    await act(async () => {
      document.querySelector<HTMLInputElement>('[role="combobox"]')!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
    });
    expect(document.querySelector('[role="option"][aria-selected="true"]')?.textContent).toContain('Security guide');
    await pressEnter();
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith('/manual/security/');
  });

  it('retries a rejected custom loader on the next query and ignores late results after dismissal', async () => {
    const { promise, resolve: finish } = Promise.withResolvers<{ results: { data: () => Promise<{ url: string; meta: { title: string } }> }[] }>();
    const search = vi.fn(() => promise);
    const loadPagefind = vi.fn().mockRejectedValueOnce(new Error('Index unavailable')).mockResolvedValue({ search });
    await act(async () => { root.render(createElement(OrizCommandPalette, { items: [], loadPagefind })); });
    await act(async () => { opener().click(); });
    await enterQuery('first');
    expect(document.querySelector('[role="option"]')).toBeNull();
    await enterQuery('second');
    expect(loadPagefind).toHaveBeenCalledTimes(2);
    expect(search).toHaveBeenCalledWith('second');
    await dismiss();
    await act(async () => { finish({ results: [{ data: async () => ({ url: '/late/', meta: { title: 'Late result' } }) }] }); });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).not.toContain('Late result');
    expect(document.activeElement).toBe(opener());
  });
});

describe('command palette focus return', () => {
  it.each(['Escape', 'close button'])('returns to the exact pointer opener after %s dismissal', async dismissal => {
    document.querySelector<HTMLInputElement>('input')!.focus();
    await act(async () => { opener().querySelector('span')!.click(); });
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    if (dismissal === 'Escape') await dismiss();
    else {
      await act(async () => { document.querySelector<HTMLButtonElement>('[data-slot="dialog-close"]')!.click(); });
      await act(async () => { await vi.runOnlyPendingTimersAsync(); });
    }
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener());
  });

  it.each(['Escape', 'Ctrl-K'])('restores pre-shortcut input focus after %s', async dismissal => {
    const input = document.querySelector<HTMLInputElement>('input')!;
    input.focus();
    await act(async () => { shortcut(); });
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    if (dismissal === 'Escape') await dismiss();
    else {
      await act(async () => { shortcut(); });
      await act(async () => { await vi.runOnlyPendingTimersAsync(); });
    }
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it('returns to a connected search opener when the original opener disconnects', async () => {
    await act(async () => { opener().click(); });
    opener().remove();
    await dismiss();
    expect(document.activeElement).toBe(document.getElementById('fallback'));
  });
});
