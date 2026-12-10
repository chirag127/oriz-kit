// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADSENSE_SCRIPT_ID,
  adGate,
  isSlowConnection,
  isTruthyFlag,
  lazyLoadAdSlot,
  shouldShowAds,
} from '../src/index.js';

const base = { enabled: 'true', client: 'ca-pub-123', consent: { adsOptOut: false } } as const;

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
    expect(adGate({ ...base, consent: { adsOptOut: true } })).toBe('opted-out');
    expect(adGate({ ...base, consent: null })).toBe('no-choice');
    expect(adGate({ ...base, consent: null, allowBeforeChoice: true })).toBe('ok');
    expect(adGate({ ...base, connection: { saveData: true } })).toBe('slow-connection');
    expect(adGate({ ...base, connection: { effectiveType: '2g' } })).toBe('slow-connection');
    expect(shouldShowAds({ ...base, connection: { effectiveType: '4g' } })).toBe(true);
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
  beforeEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '<div id="slot"></div>';
    delete window.adsbygoogle;
    FakeObserver.instances = [];
  });

  const slot = (): HTMLElement => document.getElementById('slot') as HTMLElement;
  const Impl = FakeObserver as unknown as typeof IntersectionObserver;

  it('loads nothing when the gate says no', () => {
    const handle = lazyLoadAdSlot(slot(), { ...base, enabled: 'false', slot: '42', IntersectionObserverImpl: Impl });
    expect(handle.reason).toBe('disabled');
    expect(slot().hidden).toBe(true);
    expect(FakeObserver.instances).toHaveLength(0);
    expect(document.getElementById(ADSENSE_SCRIPT_ID)).toBeNull();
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
    expect(window.adsbygoogle).toHaveLength(1);
  });

  it('falls back to window load when IntersectionObserver is missing', async () => {
    const handle = lazyLoadAdSlot(slot(), { ...base, slot: '42', IntersectionObserverImpl: undefined });
    if (document.readyState !== 'complete') {
      window.dispatchEvent(new Event('load'));
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(handle.loaded()).toBe(true);
  });
});
