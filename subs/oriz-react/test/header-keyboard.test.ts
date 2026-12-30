// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initShellMenus } from '@chirag127/oriz-browser';
import { OrizHeader } from '../src/header.js';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function disclosureFixture(currentPath?: string) {
  const mount = document.createElement('div');
  mount.innerHTML = renderToStaticMarkup(createElement(OrizHeader, {
    name: 'Oriz', homeHref: '/', search: false, currentPath,
    nav: [
      { label: 'Tools', items: [{ label: 'Text', href: '/tools/text/' }] },
      { label: 'Guides', items: [{ label: 'Learn', href: '/blog/learn/' }] },
    ],
    sidebar: { groups: [{ label: 'Library', collapsible: true, items: [{ label: 'Book', href: '/book/' }] }] },
  }));
  const outside = document.createElement('button');
  outside.textContent = 'Outside';
  mount.append(outside);
  document.body.append(mount);
  const cleanup = initShellMenus();
  cleanups.push(() => { cleanup(); mount.remove(); });
  const menus = [...mount.querySelectorAll<HTMLDetailsElement>('nav[aria-label="Sections"] details')];
  const phone = mount.querySelector<HTMLElement>('summary[aria-label="Open menu"]')!.parentElement as HTMLDetailsElement;
  const nested = phone.querySelector<HTMLDetailsElement>('details[data-oriz-nav-group]')!;
  return { mount, menus, phone, nested, outside, cleanup };
}

describe('native disclosure interactions', () => {
  it('preserves the current nested group while its phone menu is hidden, including focus and opening clicks', () => {
    const { phone, nested, outside } = disclosureFixture('/tools/text/');
    const opener = phone.querySelector<HTMLElement>(':scope > summary')!;
    expect(phone.open).toBe(false);
    expect(nested.open).toBe(true);
    outside.focus();
    outside.click();
    expect(nested.open).toBe(true);
    opener.focus();
    expect(nested.open).toBe(true);
    opener.click();
    expect(phone.open).toBe(true);
    expect(nested.open).toBe(true);
    expect(document.activeElement).toBe(opener);
    const link = nested.querySelector<HTMLAnchorElement>('a')!;
    link.focus();
    link.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(nested.open).toBe(false);
    expect(phone.open).toBe(true);
    expect(document.activeElement).toBe(nested.querySelector(':scope > summary'));
  });

  it.each(['click', 'focus'] as const)('closes both visible phone and nested disclosures on outside %s without restoring focus', (action) => {
    const { phone, nested, outside } = disclosureFixture('/tools/text/');
    phone.open = true;
    nested.querySelector<HTMLAnchorElement>('a')!.focus();
    expect(nested.open).toBe(true);
    if (action === 'click') outside.click();
    else outside.focus();
    expect(phone.open).toBe(false);
    expect(nested.open).toBe(false);
    if (action === 'focus') expect(document.activeElement).toBe(outside);
    else expect(document.activeElement).not.toBe(phone.querySelector(':scope > summary'));
  });
  it('keeps Enter, Space, Tab and Shift+Tab native and closes on focus departure without moving focus back', () => {
    const { menus: [menu], outside } = disclosureFixture();
    const summary = menu.querySelector<HTMLElement>('summary')!;
    summary.focus();
    for (const [key, shiftKey] of [['Enter', false], [' ', false], ['Tab', false], ['Tab', true]] as const) {
      const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
      summary.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    // Native details state is supplied by the browser; Happy DOM does not synthesize keyboard default actions.
    menu.open = true;
    menu.dispatchEvent(new Event('toggle'));
    const link = menu.querySelector<HTMLAnchorElement>('a')!;
    link.focus();
    expect(menu.open).toBe(true);
    summary.focus();
    expect(menu.open).toBe(true);
    outside.focus();
    expect(menu.open).toBe(false);
    expect(document.activeElement).toBe(outside);
  });

  it('opens only one top-level disclosure while leaving a nested mobile disclosure inside its parent', () => {
    const { menus: [first, second], phone, nested } = disclosureFixture();
    first.open = true;
    first.dispatchEvent(new Event('toggle'));
    second.open = true;
    second.dispatchEvent(new Event('toggle'));
    expect(first.open).toBe(false);
    expect(second.open).toBe(true);
    phone.open = true;
    phone.dispatchEvent(new Event('toggle'));
    nested.open = true;
    nested.dispatchEvent(new Event('toggle'));
    expect(second.open).toBe(false);
    expect(phone.open).toBe(true);
    expect(nested.open).toBe(true);
  });

  it('Escape closes the nearest disclosure and restores its actual opener, then the outer phone opener', () => {
    const { phone, nested } = disclosureFixture();
    phone.open = true;
    nested.open = true;
    const link = nested.querySelector<HTMLAnchorElement>('a')!;
    link.focus();
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    link.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(nested.open).toBe(false);
    expect(phone.open).toBe(true);
    const summary = nested.querySelector<HTMLElement>('summary')!;
    expect(document.activeElement).toBe(summary);
    summary.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(phone.open).toBe(false);
    expect(document.activeElement).toBe(phone.querySelector(':scope > summary'));
  });

  it('click outside closes menus without stealing focus and does not collapse unrelated disclosures', () => {
    const { mount, menus: [menu], outside } = disclosureFixture();
    const unrelated = document.createElement('details');
    unrelated.innerHTML = '<summary>Article</summary><p>Content</p>';
    unrelated.open = true;
    mount.append(unrelated);
    menu.open = true;
    outside.focus();
    menu.open = true;
    outside.click();
    expect(menu.open).toBe(false);
    expect(unrelated.open).toBe(true);
    expect(document.activeElement).toBe(outside);
  });

  it('does not hijack Escape from a focused control outside the menu or from another handled overlay', () => {
    const { menus: [menu], outside } = disclosureFixture();
    outside.focus();
    menu.open = true;
    outside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(menu.open).toBe(true);
    expect(document.activeElement).toBe(outside);
    const link = menu.querySelector<HTMLAnchorElement>('a')!;
    link.focus();
    const handled = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    handled.preventDefault();
    link.dispatchEvent(handled);
    expect(menu.open).toBe(true);
    expect(document.activeElement).toBe(link);
  });

  it('removes all disclosure listeners and invalidates deferred focus work on cleanup', async () => {
    const { menus: [first, second], outside, cleanup } = disclosureFixture();
    first.open = true;
    const link = first.querySelector<HTMLAnchorElement>('a')!;
    link.focus();
    link.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    cleanup();
    outside.focus();
    outside.click();
    second.open = true;
    second.dispatchEvent(new Event('toggle'));
    second.querySelector<HTMLElement>('summary')!.click();
    link.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await Promise.resolve();
    expect(first.open).toBe(true);
    expect(document.activeElement).toBe(outside);
  });
});

it('returns Escape focus from a mobile navigation link to its persistent menu opener, with search disabled', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const mount = document.createElement('div');
  document.body.append(mount);
  const root = createRoot(mount);
  try {
    await act(async () => root.render(createElement(OrizHeader, {
      name: 'Oriz Images', homeHref: '/', search: false,
      sidebar: { items: [{ label: 'Compress', href: '/compress/' }] },
    })));
    expect(mount.querySelector('[data-oriz-palette-open]')).toBeNull();
    const opener = mount.querySelector<HTMLElement>('summary[aria-label="Open menu"]')!;
    const menu = opener.parentElement as HTMLDetailsElement;
    menu.open = true;
    const link = menu.querySelector<HTMLAnchorElement>('a[href="/compress/"]')!;
    link.focus();
    link.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(menu.open).toBe(false);
    expect(document.activeElement).toBe(opener);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    mount.remove();
    vi.unstubAllGlobals();
  }
});
