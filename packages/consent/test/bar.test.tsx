// @vitest-environment happy-dom
import axe from 'axe-core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CONSENT_STORAGE_KEY,
  ConsentBanner,
  ConsentBar,
  ConsentSettingsButton,
  consentInitScript,
  createConsentChoice,
  writeConsent,
} from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const html = () => document.documentElement;
const runInit = () => new Function(consentInitScript)();
const setGpc = (value: boolean | undefined) =>
  Object.defineProperty(navigator, 'globalPrivacyControl', { value, configurable: true });

let root: Root | undefined;
let container: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = '';
  html().removeAttribute('data-consent');
  localStorage.clear();
  setGpc(undefined);
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
});

const mount = (el = <ConsentBar />) =>
  act(() => {
    root = createRoot(container);
    root.render(
      <>
        {el}
        <ConsentSettingsButton />
      </>,
    );
  });
const bar = () => {
  const el = document.querySelector<HTMLElement>('[data-oriz-consent]');
  if (!el) throw new Error('bar missing');
  return el;
};
const click = (selector: string) =>
  act(() => {
    const el = document.querySelector<HTMLElement>(selector);
    el?.focus();
    el?.click();
  });

describe('consentInitScript (runs in <head> before paint)', () => {
  it('marks <html> data-consent="unset" when no choice is stored', () => {
    runInit();
    expect(html().getAttribute('data-consent')).toBe('unset');
  });

  it('leaves <html> alone when a valid choice is stored', () => {
    writeConsent(createConsentChoice({ analytics: true }));
    runInit();
    expect(html().hasAttribute('data-consent')).toBe(false);
  });

  it('treats an expired or broken choice as no choice', () => {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(createConsentChoice({}, new Date('2020-01-01'))));
    runInit();
    expect(html().getAttribute('data-consent')).toBe('unset');
    html().removeAttribute('data-consent');
    localStorage.setItem(CONSENT_STORAGE_KEY, '{nope');
    runInit();
    expect(html().getAttribute('data-consent')).toBe('unset');
  });

  it('never marks the page when Global Privacy Control is on (it counts as Reject)', () => {
    setGpc(true);
    runInit();
    expect(html().hasAttribute('data-consent')).toBe(false);
  });
});

describe('ConsentBar static HTML', () => {
  it('is in the page flow (never fixed), links to /privacy/ and is shown only by the head script CSS', () => {
    const out = renderToStaticMarkup(<ConsentBar />);
    expect(out).toContain('data-oriz-consent=""');
    expect(out).not.toMatch(/\bfixed\b/);
    expect(out).toContain('href="/privacy/"');
    // Shown before hydration only when the head script marked the page, so nothing shifts.
    expect(out).toContain(':root[data-consent=unset] [data-oriz-consent]');
    expect(out).not.toContain('hidden=""');
    expect(out).not.toContain('text-xs');
  });

  it('renders nothing when the site has no consent-gated tool', () => {
    expect(renderToStaticMarkup(<ConsentBar needed={false} />)).toBe('');
  });

  it('ConsentBanner is the same in-flow bar', () => {
    expect(ConsentBanner).toBe(ConsentBar);
  });
});

describe('ConsentBar in the browser', () => {
  it('shows with no choice, then hides for good after Accept and clears the <html> mark', () => {
    runInit();
    mount();
    expect(bar().hidden).toBe(false);
    expect(bar().hasAttribute('data-open')).toBe(true);
    click('[data-consent-accept]');
    expect(bar().hidden).toBe(true);
    expect(bar().hasAttribute('data-open')).toBe(false);
    expect(html().hasAttribute('data-consent')).toBe(false);
    // A reload: the head script finds the choice and the bar stays hidden.
    act(() => root?.unmount());
    root = undefined;
    runInit();
    mount();
    expect(html().hasAttribute('data-consent')).toBe(false);
    expect(bar().hidden).toBe(true);
  });

  it('Reject also hides it for good', () => {
    runInit();
    mount();
    click('[data-consent-reject]');
    expect(bar().hidden).toBe(true);
    expect(html().hasAttribute('data-consent')).toBe(false);
  });

  it('reopens from "Privacy choices" with focus on its heading', () => {
    writeConsent(createConsentChoice({}));
    mount();
    expect(bar().hidden).toBe(true);
    click('[data-consent-open]');
    expect(bar().hidden).toBe(false);
    expect(document.activeElement?.id).toBe(bar().getAttribute('aria-labelledby'));
  });

  it('every button and link is at least 44 px tall (h-11)', () => {
    mount();
    for (const el of bar().querySelectorAll('button, a')) expect(el.className).toMatch(/\b(h-11|min-h-11)\b/);
  });

  it('has no serious or critical axe issues', async () => {
    mount();
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    const bad = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id);
    expect(bad).toEqual([]);
  });
});
