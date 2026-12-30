// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADSENSE_SCRIPT_ID,
  adGate,
  isSlowConnection,
  isTruthyFlag,
  lazyLoadAdSlot,
  shouldShowAds,
  loadAdsenseScript,
  releaseAdsenseScript,
  switchAdsOff,
} from '../src/index.js';

import { consentSource } from './consent.js';
import { installDocument } from './document.js';
const base = { enabled: 'true', client: 'ca-pub-123', consent: consentSource().source, consentRevision: 1, routeClass: 'public' } as const;

describe('flags', () => {
  it('is off by default and only "true" or "1" turns it on', () => {
    expect(isTruthyFlag(undefined)).toBe(false);
    expect(isTruthyFlag('')).toBe(false);
    expect(isTruthyFlag('false')).toBe(false);
    expect(isTruthyFlag('yes')).toBe(false);
    expect(isTruthyFlag('true')).toBe(true);
    expect(isTruthyFlag('1')).toBe(true);
    expect(isTruthyFlag(true)).toBe(true);
  });

  it('gates on flag, client, consent and connection', () => {
    expect(adGate({ ...base, enabled: undefined })).toBe('disabled');
    expect(adGate({ ...base, client: '' })).toBe('no-client');
    expect(adGate({ ...base, consent: consentSource(false).source })).toBe('opted-out');
    expect(adGate({ ...base, consent: undefined })).toBe('no-choice');
    expect(adGate({ ...base, consent: consentSource(true, false).source })).toBe('no-choice');
    expect(adGate({ ...base, consentRevision: 2 })).toBe('no-choice');
    expect(adGate({ ...base, routeClass: 'sensitive' })).toBe('restricted-route');
    expect(adGate({ ...base, routeClass: 'children' })).toBe('restricted-route');
    expect(adGate({ ...base, connection: { saveData: true } })).toBe('slow-connection');
    expect(adGate({ ...base, connection: { effectiveType: '2g' } })).toBe('slow-connection');
    expect(shouldShowAds({ ...base, connection: { effectiveType: '4g' } })).toBe(true);
  });

  it('rejects malformed snapshots and does not accept a legacy bypass', () => {
    for (const snapshot of [null, {}, { adsOptOut: false }, { revision: 1, decided: true, choices: { advertising: true } }]) {
      const input = { ...base, consent: { snapshot: () => snapshot, subscribe: () => () => {} }, allowBeforeChoice: true };
      expect(adGate(input as unknown as Parameters<typeof adGate>[0])).toBe('no-choice');
    }
  });

  it('treats a missing connection API as not slow', () => {
    expect(isSlowConnection(undefined)).toBe(false);
  });
});

class FakeObserver {
  static instances: FakeObserver[] = [];
  observed: Element[] = [];
  disconnected = false;
  readonly callback: IntersectionObserverCallback;
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    FakeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.observed.push(target);
  }
  disconnect(): void {
    this.disconnected = true;
  }
  unobserve(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
  trigger(isIntersecting: boolean): void {
    this.callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}

describe('lazyLoadAdSlot', () => {
  let disposeDocument: () => Promise<void>;
  beforeEach(() => {
    disposeDocument = installDocument();
    vi.useFakeTimers();
    document.head.innerHTML = '';
    document.body.innerHTML = '<div id="slot"></div>';
    delete window.adsbygoogle;
    delete window.__orizAdsOff;
    localStorage.clear();
    FakeObserver.instances = [];
  });

  afterEach(async () => { releaseAdsenseScript(base); vi.useRealTimers(); await disposeDocument(); });

  const slot = (): HTMLElement => document.getElementById('slot') as HTMLElement;
  const Impl = FakeObserver as unknown as typeof IntersectionObserver;

  it('loads nothing when the gate says no', () => {
    const handle = lazyLoadAdSlot(slot(), { ...base, enabled: 'false', slot: '42', IntersectionObserverImpl: Impl });
    expect(handle.reason).toBe('disabled');
    expect(slot().hidden).toBe(true);
    expect(FakeObserver.instances).toHaveLength(0);
    expect(document.getElementById(ADSENSE_SCRIPT_ID)).toBeNull();
    handle.destroy();
  });

  it('waits for the slot to near the viewport, then loads the script once', () => {
    const handle = lazyLoadAdSlot(slot(), { ...base, slot: '42', IntersectionObserverImpl: Impl });
    expect(handle.reason).toBe('ok');
    expect(document.getElementById(ADSENSE_SCRIPT_ID)).toBeNull();

    const observer = FakeObserver.instances[0];
    observer?.trigger(false);
    expect(handle.loaded()).toBe(false);
    observer?.trigger(true);
    observer?.trigger(true);

    expect(handle.loaded()).toBe(true);
    expect(observer?.disconnected).toBe(true);
    const script = document.getElementById(ADSENSE_SCRIPT_ID) as HTMLScriptElement;
    expect(script.src).toBe('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-123');
    const ins = slot().querySelectorAll('ins.adsbygoogle');
    expect(ins).toHaveLength(1);
    expect((ins[0] as HTMLElement).dataset.adSlot).toBe('42');
    expect(window.adsbygoogle).toBeUndefined();
    script.dispatchEvent(new Event('load'));
    expect(window.adsbygoogle).toHaveLength(1);
    handle.destroy();
  });

  it('cancels a queued fallback after destroy or withdrawal', () => {
    for (const destroy of [true, false]) {
      const consent = consentSource();
      const handle = lazyLoadAdSlot(slot(), { ...base, consent: consent.source, slot: '42', IntersectionObserverImpl: undefined });
      if (destroy) handle.destroy(); else consent.set(false);
      window.dispatchEvent(new Event('load'));
      vi.runAllTimers();
      expect(handle.loaded()).toBe(false);
      expect(document.getElementById(ADSENSE_SCRIPT_ID)).toBeNull();
      expect(slot().querySelector('ins')).toBeNull();
      handle.destroy();
    }
  });

  it('rechecks permission even if a disconnected observer delivers a callback', () => {
    const consent = consentSource();
    const handle = lazyLoadAdSlot(slot(), { ...base, consent: consent.source, slot: '42', IntersectionObserverImpl: Impl });
    consent.set(false);
    FakeObserver.instances[0]?.trigger(true);
    expect(handle.loaded()).toBe(false);
    expect(slot().hidden).toBe(true);
    expect(document.getElementById(ADSENSE_SCRIPT_ID)).toBeNull();
    handle.destroy();
  });

  it('deduplicates scripts and refuses a conflicting publisher', () => {
    const first = loadAdsenseScript(base);
    expect(first).not.toBeNull();
    expect(loadAdsenseScript(base)).toBe(first);
    const conflicting = { ...base, client: 'ca-pub-456' };
    expect(loadAdsenseScript(conflicting)).toBeNull();
    releaseAdsenseScript(conflicting);
    expect(window.__orizAdsOff).toBe(true);
    expect(document.querySelectorAll(`#${ADSENSE_SCRIPT_ID}`)).toHaveLength(0);
  });

  it('cancels pending work on the global off event', () => {
    const handle = lazyLoadAdSlot(slot(), { ...base, slot: '42', IntersectionObserverImpl: Impl });
    switchAdsOff();
    FakeObserver.instances[0]?.trigger(true);
    expect(handle.loaded()).toBe(false);
    expect(slot().hidden).toBe(true);
    expect(document.getElementById(ADSENSE_SCRIPT_ID)).toBeNull();
    handle.destroy();
  });

  it('abandons pending script on withdrawal and never reinserts on regrant', () => {
    const permission = consentSource();
    const handle = lazyLoadAdSlot(slot(), { ...base, consent: permission.source, slot: '42', IntersectionObserverImpl: Impl });
    FakeObserver.instances[0]?.trigger(true);
    const first = document.getElementById(ADSENSE_SCRIPT_ID)!;
    const foreign = { foreign: true };
    expect(window.adsbygoogle).toBeUndefined();
    window.adsbygoogle = [foreign];
    permission.set(false);
    expect(first.isConnected).toBe(false);
    expect(window.adsbygoogle).toEqual([foreign]);
    expect(slot().querySelector('ins')).toBeNull();
    first.dispatchEvent(new Event('load'));
    permission.set(true);
    FakeObserver.instances.at(-1)?.trigger(true);
    expect(handle.loaded()).toBe(false);
    expect(document.getElementById(ADSENSE_SCRIPT_ID)).toBeNull();
    handle.destroy();
    expect(document.getElementById(ADSENSE_SCRIPT_ID)).toBeNull();
    expect(window.adsbygoogle).toEqual([foreign]);
  });

  it('retains an explicitly loaded runtime through withdrawal, regrant and destroy', () => {
    const permission = consentSource();
    const handle = lazyLoadAdSlot(slot(), { ...base, consent: permission.source, slot: '42', IntersectionObserverImpl: Impl });
    FakeObserver.instances[0]?.trigger(true);
    const script = document.getElementById(ADSENSE_SCRIPT_ID)!;
    script.dispatchEvent(new Event('load'));
    permission.set(false);
    expect(script.isConnected).toBe(true);
    expect(handle.loaded()).toBe(false);
    expect(slot().querySelector('ins')).toBeNull();
    expect(window.adsbygoogle).toEqual([]);
    permission.set(true);
    FakeObserver.instances.at(-1)?.trigger(true);
    expect(handle.loaded()).toBe(true);
    expect(document.getElementById(ADSENSE_SCRIPT_ID)).toBe(script);
    expect(window.adsbygoogle).toHaveLength(1);
    handle.destroy();
    expect(script.isConnected).toBe(true);
    expect(window.adsbygoogle).toEqual([]);
  });

  it('falls back to window load when IntersectionObserver is missing', () => {
    const handle = lazyLoadAdSlot(slot(), { ...base, slot: '42', IntersectionObserverImpl: undefined });
    if (document.readyState !== 'complete') {
      window.dispatchEvent(new Event('load'));
    }
    vi.runAllTimers();
    expect(handle.loaded()).toBe(true);
    handle.destroy();
  });
});
