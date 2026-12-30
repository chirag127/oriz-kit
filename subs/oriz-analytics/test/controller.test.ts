import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAnalyticsController, type ConsentSnapshot, type AnalyticsOptions, type AnalyticsEvent } from '../src/index.js';

function fixture() {
  let state: ConsentSnapshot = { revision: 1, decided: false, choices: { analytics: false, recording: false, advertising: false } };
  const listeners = new Set<(s: ConsentSnapshot) => void>();
  const consent = { snapshot: () => state, subscribe(fn: (s: ConsentSnapshot) => void) { listeners.add(fn); return () => { listeners.delete(fn); }; } };
  const scripts: Array<{ src: string; onload?: () => void; onerror?: () => void; removed: boolean; remove(): void }> = [];
  const attributes = new Map<string, string>();
  const doc = {
    referrer: '',
    documentElement: { setAttribute: (key: string, value: string) => attributes.set(key, value) },
    querySelector: (selector: string) => selector === '[data-clarity-unmask]' && attributes.has('data-clarity-unmask') ? {} : null,
    querySelectorAll: () => scripts.filter(script => !script.removed),
    createElement: () => ({ removed: false, remove() { this.removed = true; } }),
    head: { appendChild: (script: typeof scripts[number]) => scripts.push(script) },
  };
  const win: { [key: `ga-disable-${string}`]: boolean | undefined; location: { origin: string; search: string; hash: string }; dataLayer?: Array<ArrayLike<unknown>>; clarity?: ((...args: unknown[]) => void) & { q?: Array<ArrayLike<unknown>> } } = { location: { origin: 'https://example.invalid', search: '', hash: '' } };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  const make = (extra: Partial<AnalyticsOptions> = {}) => createAnalyticsController({ consent, pathname: '/tools/?secret=x#input', routeClass: 'public', ga4Id: 'G-ABCD1234', ...extra });
  return { consent, scripts, attributes, doc, win, make, listeners, update(analytics: boolean, recording = false, decided = true) { state = { revision: 1, decided, choices: { analytics, recording, advertising: true } }; for (const listener of listeners) listener(state); }, commands() { return win.dataLayer?.map(value => Array.from(value)) ?? []; } };
}
afterEach(() => vi.unstubAllGlobals());
describe('offline consent provider boundary', () => {
  it('constructs and starts without browser globals', () => {
    vi.stubGlobal('document', undefined); vi.stubGlobal('window', undefined);
    const consent = { snapshot: () => ({ revision: 1, decided: false, choices: { analytics: false, recording: false, advertising: false } }), subscribe: () => () => {} };
    const controller = createAnalyticsController({ consent, pathname: '/', routeClass: 'public' });
    controller.start(); expect(controller.track({ name: 'tool_action', action: 'open' })).toBe(false); controller.destroy();
  });
  it('has no script, queue, preconnect or dispatch before a decided grant', () => {
    const f = fixture(); const c = f.make(); c.start(); f.update(true, false, false);
    expect(f.scripts).toEqual([]); expect(f.win.dataLayer).toBeUndefined(); expect(c.track({ name: 'tool_action', action: 'open' })).toBe(false);
    f.update(true); expect(f.scripts[0].src).toBe('https://www.googletagmanager.com/gtag/js?id=G-ABCD1234');
  });
  it.each(['sensitive', 'children'] as const)('excludes %s routes', routeClass => {
    const f = fixture(); f.update(true, true); f.make({ routeClass, clarityId: 'abcd1234', clarityEligible: true }).start(); expect(f.scripts).toEqual([]);
  });
  it.each([undefined, '', 'https://evil.invalid', 'G-ABCD&x=y'])('does not load invalid or missing GA ID %s', ga4Id => {
    const f = fixture(); f.update(true); f.make({ ga4Id }).start(); expect(f.scripts).toEqual([]);
  });
  it('deduplicates concurrent starts and keeps a shared live owner', () => {
    const f = fixture(); f.update(true); const a = f.make(); const b = f.make(); a.start(); a.start(); b.start();
    expect(f.scripts).toHaveLength(1); a.destroy(); f.scripts[0].onload?.();
    expect(b.track({ name: 'navigation', destination: 'home' })).toBe(true);
    b.destroy(); expect(f.listeners.size).toBe(0); expect(b.track({ name: 'navigation', destination: 'home' })).toBe(false);
  });
  it('fails conflicting IDs closed including the first controller', () => {
    const f = fixture(); f.update(true); const a = f.make(); a.start(); f.scripts[0].onload?.(); f.make({ ga4Id: 'G-OTHER123' }).start();
    expect(f.scripts).toHaveLength(1); expect(a.track({ name: 'tool_action', action: 'open' })).toBe(false);
    expect(f.commands().at(-1)).toEqual(['consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }]);
  });
  it.each(['source', 'path'] as const)('fails a conflicting %s closed', kind => {
    const f = fixture(); f.update(true); const first = f.make(); first.start(); f.scripts[0].onload?.();
    const consent = kind === 'source' ? { snapshot: f.consent.snapshot, subscribe: f.consent.subscribe } : f.consent;
    f.make({ consent, pathname: kind === 'path' ? '/other/' : '/tools/' }).start();
    expect(f.scripts).toHaveLength(1);
    expect(first.track({ name: 'tool_action', action: 'open' })).toBe(false);
  });
  it('sets GA opt-out on withdrawal and clears it only for a fresh grant', () => {
    const f = fixture(); f.update(true); const c = f.make({ ga4Id: 'G-ORIZTEST' }); c.start();
    expect(f.win['ga-disable-G-ORIZTEST']).toBe(true);
    f.scripts[0].onload?.(); expect(f.win['ga-disable-G-ORIZTEST']).toBe(false);
    f.update(false); expect(f.win['ga-disable-G-ORIZTEST']).toBe(true);
    expect(c.track({ name: 'tool_action', action: 'open' })).toBe(false);
    expect(f.commands().at(-1)).toEqual(['consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }]);
    f.update(true); expect(f.win['ga-disable-G-ORIZTEST']).toBe(false);
    expect(c.track({ name: 'tool_action', action: 'open' })).toBe(true);
    expect(f.scripts).toHaveLength(1);
    c.destroy(); expect(f.win['ga-disable-G-ORIZTEST']).toBe(true);
  });
  it('does not configure or dispatch on a withdrawn late load or retry it', () => {
    const f = fixture(); f.update(true); const c = f.make(); c.start(); f.update(false); f.scripts[0].onload?.(); f.update(true);
    expect(f.scripts[0].removed).toBe(true); expect(f.scripts).toHaveLength(1); expect(f.commands().some(command => command[0] === 'config')).toBe(false);
    expect(f.win['ga-disable-G-ABCD1234']).toBe(true);
    expect(c.track({ name: 'theme_change', theme: 'dark' })).toBe(false);
  });
  it('does not configure on a destroyed late load', () => {
    const f = fixture(); f.update(true); const c = f.make(); c.start(); c.destroy(); f.scripts[0].onload?.();
    expect(f.commands().some(command => command[0] === 'config')).toBe(false); expect(f.listeners.size).toBe(0);
  });
  it('minimizes events and denies all advertising independently of choices', () => {
    const f = fixture(); f.update(true); const c = f.make(); c.start(); f.scripts[0].onload?.();
    expect(c.track({ name: 'tool_action', action: 'complete' })).toBe(true);
    expect(f.commands().at(-1)).toEqual(['event', 'tool_action', { action: 'complete', send_to: 'G-ABCD1234', page_location: 'https://example.invalid/tools/', page_referrer: '', page_title: '' }]);
    expect(c.track({ name: 'tool_action', action: 'complete', input: 'secret' } as AnalyticsEvent)).toBe(false);
    expect(c.track({ name: 'tool_action', action: 'secret' } as unknown as AnalyticsEvent)).toBe(false);
    expect(c.track({ name: 'toString' } as unknown as AnalyticsEvent)).toBe(false);
    f.update(false); expect(c.track({ name: 'tool_action', action: 'complete' })).toBe(false);
    expect(f.commands().at(-1)?.[2]).toMatchObject({ analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', ad_storage: 'denied' });
  });
  it('requires separate recording grant and explicit Clarity eligibility', () => {
    const f = fixture(); f.update(true, true); f.make({ ga4Id: undefined, clarityId: 'abcd1234' }).start(); expect(f.scripts).toEqual([]);
    const c = f.make({ ga4Id: undefined, clarityId: 'abcd1234', clarityEligible: true }); f.update(true, false); c.start(); expect(f.scripts).toEqual([]);
    f.update(false, true); expect(f.scripts[0].src).toBe('https://www.clarity.ms/tag/abcd1234'); expect(f.attributes.get('data-clarity-mask')).toBe('true');
    expect(Array.from(f.win.clarity!.q![0])).toEqual(['consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }]);
    f.update(false, false); expect(Array.from(f.win.clarity!.q!.at(-1)!)).toEqual(['consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }]);
  });
  it.each(['query', 'hash', 'referrer'])('refuses Clarity with automatic URL leakage: %s', kind => {
    const f = fixture(); if (kind === 'query') f.win.location.search = '?private=x'; if (kind === 'hash') f.win.location.hash = '#private'; if (kind === 'referrer') f.doc.referrer = 'https://example.invalid/private';
    f.update(false, true); f.make({ ga4Id: undefined, clarityId: 'abcd1234', clarityEligible: true }).start(); expect(f.scripts).toEqual([]);
  });
  it.each(['query', 'hash', 'referrer', 'unmask'])('rechecks Clarity before a deferred recording grant: %s', kind => {
    const f = fixture(); const c = f.make({ ga4Id: undefined, clarityId: 'abcd1234', clarityEligible: true }); c.start();
    if (kind === 'query') f.win.location.search = '?private=x';
    if (kind === 'hash') f.win.location.hash = '#private';
    if (kind === 'referrer') f.doc.referrer = 'https://example.invalid/private';
    if (kind === 'unmask') f.attributes.set('data-clarity-unmask', 'true');
    f.update(false, true);
    expect(f.scripts).toEqual([]); expect(f.win.clarity).toBeUndefined(); expect(f.win.dataLayer).toBeUndefined();
    f.win.location.search = ''; f.win.location.hash = ''; f.doc.referrer = ''; f.attributes.delete('data-clarity-unmask');
    f.update(false, false); f.update(false, true);
    expect(f.scripts).toEqual([]); expect(f.win.clarity).toBeUndefined();
  });
  it.each(['query', 'hash', 'referrer', 'unmask'])('rechecks Clarity before loaded-provider reactivation: %s', kind => {
    const f = fixture(); f.update(false, true);
    f.make({ ga4Id: undefined, clarityId: 'abcd1234', clarityEligible: true }).start(); f.scripts[0].onload?.(); f.update(false, false);
    if (kind === 'query') f.win.location.search = '?private=x';
    if (kind === 'hash') f.win.location.hash = '#private';
    if (kind === 'referrer') f.doc.referrer = 'https://example.invalid/private';
    if (kind === 'unmask') f.attributes.set('data-clarity-unmask', 'true');
    const isGrant = (value: ArrayLike<unknown>) => {
      const payload = value[1];
      return typeof payload === 'object' && payload !== null && 'analytics_Storage' in payload && payload.analytics_Storage === 'granted';
    };
    const before = f.win.clarity!.q!.filter(isGrant).length; f.update(false, true);
    expect(f.win.clarity!.q!.filter(isGrant).length).toBe(before); expect(f.scripts).toHaveLength(1);
    expect(Array.from(f.win.clarity!.q!.at(-1)!)).toEqual(['consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }]);
  });
  it.each([
    ['ga4', 'https://www.googletagmanager.com/gtag/js?id=G-EXTERNAL'],
    ['clarity', 'https://www.clarity.ms/tag/external'],
  ] as const)('refuses a pending external %s script without adopting or removing it', (provider, src) => {
    const f = fixture(); const external = { src, removed: false, remove() { this.removed = true; } }; f.scripts.push(external);
    f.update(true, true);
    const c = f.make(provider === 'ga4' ? {} : { ga4Id: undefined, clarityId: 'abcd1234', clarityEligible: true }); c.start(); c.destroy();
    expect(f.scripts).toEqual([external]); expect(external.removed).toBe(false);
    expect(f.win.dataLayer).toBeUndefined(); expect(f.win).not.toHaveProperty('gtag'); expect(f.win.clarity).toBeUndefined();
  });
  it.each([
    ['ga4', 'https://www.googletagmanager.com/gtag/js?id=G-EXTERNAL'],
    ['clarity', 'https://www.clarity.ms/tag/external'],
  ] as const)('rechecks pending external %s scripts before a deferred grant', (provider, src) => {
    const f = fixture(); const c = f.make(provider === 'ga4' ? {} : { ga4Id: undefined, clarityId: 'abcd1234', clarityEligible: true }); c.start();
    const external = { src, removed: false, remove() { this.removed = true; } }; f.scripts.push(external); f.update(true, true); c.destroy();
    expect(f.scripts).toEqual([external]); expect(external.removed).toBe(false);
    expect(f.win.dataLayer).toBeUndefined(); expect(f.win).not.toHaveProperty('gtag'); expect(f.win.clarity).toBeUndefined();
  });
  it('does not retry a provider error', () => {
    const f = fixture(); f.update(true); const c = f.make(); c.start(); f.scripts[0].onerror?.(); f.update(false); f.update(true); expect(f.scripts).toHaveLength(1); expect(c.track({ name: 'tool_action', action: 'open' })).toBe(false);
  });
});
