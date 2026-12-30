// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ADS_OFF_STORAGE_KEY,
  ADS_ROOT_ATTRIBUTE,
  ADSENSE_SCRIPT_ID,
  AdSlot,
  AdsProvider,
  type AdsProviderProps,
  AdsToggle,
  adsInitScript,
  readAdsOff,
  switchAdsOff,
} from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { consentSource } from './consent.js';
import { installDocument } from './document.js';
const CLIENT = 'ca-pub-123';
let consent = consentSource();

// Manual idle queue so each test decides when the browser is "idle".
let idleQueue: Array<() => void> = [];
function runIdle(): void {
  // A fresh document starts loading; deliver page load before its idle callback.
  window.dispatchEvent(new Event('load'));
  const queue = idleQueue;
  idleQueue = [];
  for (const callback of queue) callback();
}

class FakeObserver {
  static instances: FakeObserver[] = [];
  readonly callback: IntersectionObserverCallback;
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    FakeObserver.instances.push(this);
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
  trigger(isIntersecting: boolean): void {
    this.callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}

function setConnection(value: { saveData?: boolean; effectiveType?: string } | undefined): void {
  Object.defineProperty(navigator, 'connection', { value, configurable: true });
}

let root: Root | undefined;
let container: HTMLElement;
let disposeDocument: () => Promise<void>;

beforeEach(() => {
  disposeDocument = installDocument();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.removeAttribute(ADS_ROOT_ATTRIBUTE);
  localStorage.clear();
  delete window.adsbygoogle;
  delete window.__orizAdsOff;
  consent = consentSource();
  setConnection(undefined);
  idleQueue = [];
  FakeObserver.instances = [];
  Object.defineProperty(window, 'requestIdleCallback', {
    value: (callback: () => void) => idleQueue.push(callback),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(window, 'cancelIdleCallback', { value: () => undefined, configurable: true, writable: true });
  Object.defineProperty(window, 'IntersectionObserver', { value: FakeObserver, configurable: true, writable: true });
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(async () => {
  act(() => root?.unmount());
  root = undefined;
  await disposeDocument();
});

function App(props: Partial<AdsProviderProps>): React.ReactElement {
  return (
    <AdsProvider enabled="true" client={CLIENT} consent={consent.source} consentRevision={1} routeClass="public" {...props}>
      <main>Tool</main>
      <AdSlot slot="42" />
      <AdsToggle />
    </AdsProvider>
  );
}

function mount(props: Partial<AdsProviderProps> = {}): void {
  act(() => {
    root = createRoot(container);
    root.render(<App {...props} />);
  });
}

const script = (): Element | null => document.getElementById(ADSENSE_SCRIPT_ID);
const slotElement = (): HTMLElement | null => container.querySelector<HTMLElement>('[data-oriz-ad-slot]');

describe('static HTML', () => {
  it('reserves the slot height, carries the label and never includes the AdSense script', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('data-oriz-ad-slot=""');
    expect(html).toContain('min-height:280px');
    expect(html).toContain('Advertisement');
    expect(html).not.toContain('adsbygoogle.js');
    expect(html).not.toContain('<ins');
  });

  it('renders no slot when the global switch is off', () => {
    const html = renderToStaticMarkup(<App enabled={undefined} />);
    expect(html).not.toContain('data-oriz-ad-slot');
    expect(renderToStaticMarkup(<App enabled="false" />)).not.toContain('data-oriz-ad-slot');
  });

  it('renders nothing outside an AdsProvider', () => {
    expect(renderToStaticMarkup(<AdSlot slot="42" />)).toBe('');
  });
});

describe('AdsProvider', () => {
  it('blocks loading when the global switch is off', () => {
    mount({ enabled: undefined });
    act(() => {
      runIdle();
      window.dispatchEvent(new Event('pointerdown'));
    });
    expect(script()).toBeNull();
    expect(slotElement()).toBeNull();
  });

  it('loads no script before idle, then loads it after idle (Auto ads)', () => {
    mount();
    expect(script()).toBeNull();
    act(() => runIdle());
    const loaded = script() as HTMLScriptElement;
    expect(loaded).not.toBeNull();
    expect(loaded.src).toBe(`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`);
    expect(document.documentElement.getAttribute(ADS_ROOT_ATTRIBUTE)).toBe('on');
  });

  it('loads the script on the first interaction before idle', () => {
    mount();
    expect(script()).toBeNull();
    act(() => window.dispatchEvent(new Event('keydown')));
    expect(script()).not.toBeNull();
  });

  it('without Auto ads loads the script only when a slot nears the viewport', () => {
    mount({ autoAds: false });
    act(() => runIdle());
    expect(script()).toBeNull();
    act(() => FakeObserver.instances[0]?.trigger(true));
    expect(script()).not.toBeNull();
  });

  it('respects the device opt-out', () => {
    localStorage.setItem(ADS_OFF_STORAGE_KEY, '1');
    mount();
    act(() => {
      runIdle();
      window.dispatchEvent(new Event('pointerdown'));
    });
    expect(script()).toBeNull();
    expect(slotElement()?.hidden).toBe(true);
    expect(document.documentElement.getAttribute(ADS_ROOT_ATTRIBUTE)).toBe('off');
  });

  it('cancels deferred loading on withdrawal and resumes after affirmative permission', () => {
    mount();
    act(() => {
      consent.set(false);
    });
    act(() => runIdle());
    expect(script()).toBeNull();
    expect(slotElement()?.hidden).toBe(true);
    // The visitor changes their mind: ads come back without a reload.
    act(() => {
      consent.set(true);
    });
    expect(slotElement()?.hidden).toBe(false);
    act(() => runIdle());
    expect(script()).not.toBeNull();
  });

  it('cancels inserted pending script and local requests on withdrawal, regrant and unmount', () => {
    mount();
    act(() => { runIdle(); FakeObserver.instances[0]?.trigger(true); });
    const first = script()!;
    const foreign = { foreign: true };
    expect(window.adsbygoogle).toBeUndefined();
    window.adsbygoogle = [foreign];
    act(() => consent.set(false));
    expect(first.isConnected).toBe(false);
    expect(window.adsbygoogle).toEqual([foreign]);
    expect(container.querySelector('ins')).toBeNull();
    first.dispatchEvent(new Event('load'));
    act(() => consent.set(true));
    act(() => runIdle());
    expect(script()).toBeNull();
    act(() => root?.unmount());
    root = undefined;
    expect(script()).toBeNull();
    expect(window.adsbygoogle).toEqual([foreign]);
  });

  it('retains an explicitly loaded runtime through withdrawal, regrant and unmount', () => {
    mount();
    act(() => { runIdle(); FakeObserver.instances[0]?.trigger(true); });
    const loaded = script()!;
    act(() => loaded.dispatchEvent(new Event('load')));
    act(() => consent.set(false));
    expect(loaded.isConnected).toBe(true);
    expect(container.querySelector('ins')).toBeNull();
    expect(window.adsbygoogle).toEqual([]);
    act(() => consent.set(true));
    act(() => runIdle());
    expect(script()).toBe(loaded);
    act(() => root?.unmount());
    root = undefined;
    expect(loaded.isConnected).toBe(true);
    expect(window.adsbygoogle).toEqual([]);
  });

  it('keeps another eligible providers script and request when a sibling unmounts', () => {
    act(() => {
      root = createRoot(container);
      root.render(<><App key="first" /><App key="second" /></>);
    });
    act(() => runIdle());
    act(() => { for (const observer of FakeObserver.instances) observer.trigger(true); });
    const shared = script()!;
    expect(window.adsbygoogle).toBeUndefined();
    act(() => shared.dispatchEvent(new Event('load')));
    expect(window.adsbygoogle).toHaveLength(2);
    act(() => root?.render(<><App key="second" /></>));
    expect(script()).toBe(shared);
    expect(shared.isConnected).toBe(true);
    expect(window.adsbygoogle).toHaveLength(1);
    act(() => root?.unmount());
    root = undefined;
    expect(script()).toBe(shared);
    expect(window.adsbygoogle).toEqual([]);
  });

  it('cancels inserted pending script and requests on global off', () => {
    mount();
    act(() => { runIdle(); FakeObserver.instances[0]?.trigger(true); });
    expect(script()).not.toBeNull();
    act(() => switchAdsOff());
    expect(script()).toBeNull();
    expect(window.adsbygoogle).toBeUndefined();
    expect(container.querySelector('ins')).toBeNull();
  });

  it('respects a stored consent ads opt-out', () => {
    localStorage.setItem('oriz_consent_v1', JSON.stringify({ version: 1, updatedAt: '2026-12-10', adsOptOut: true }));
    mount({ consent: undefined });
    act(() => runIdle());
    expect(script()).toBeNull();
  });

  it('never grants unknown consent or a legacy opt-out false value', () => {
    localStorage.setItem('oriz_consent_v1', JSON.stringify({ adsOptOut: false }));
    mount({ consent: undefined });
    act(() => runIdle());
    expect(script()).toBeNull();
    expect(slotElement()?.hidden).toBe(true);
  });

  it('responds to global off before deferred work runs', () => {
    mount();
    act(() => switchAdsOff());
    act(() => runIdle());
    expect(script()).toBeNull();
    expect(slotElement()?.hidden).toBe(true);
  });

  it('cancels deferred loading on unmount', () => {
    mount();
    act(() => root?.unmount());
    root = undefined;
    act(() => runIdle());
    expect(script()).toBeNull();
  });

  it('deduplicates multiple providers and fails closed on conflicting clients', () => {
    act(() => {
      root = createRoot(container);
      root.render(<><App /><App /></>);
    });
    act(() => runIdle());
    expect(document.querySelectorAll(`#${ADSENSE_SCRIPT_ID}`)).toHaveLength(1);
    act(() => root?.render(<><App /><App client="ca-pub-456" /></>));
    expect(window.__orizAdsOff).toBe(true);
    expect(Array.from(container.querySelectorAll<HTMLElement>('[data-oriz-ad-slot]')).every(element => element.hidden)).toBe(true);
    expect(document.querySelectorAll(`#${ADSENSE_SCRIPT_ID}`)).toHaveLength(0);
  });

  it('blocks loading on Data Saver and 2G', () => {
    setConnection({ saveData: true });
    mount();
    act(() => {
      runIdle();
      window.dispatchEvent(new Event('pointerdown'));
    });
    expect(script()).toBeNull();
    expect(slotElement()?.hidden).toBe(true);
  });

  it('blocks loading on 2G', () => {
    setConnection({ effectiveType: '2g' });
    mount();
    act(() => runIdle());
    expect(script()).toBeNull();
  });
});

describe('AdSlot', () => {
  it('fills only after idle and when near the viewport', () => {
    mount();
    const observer = FakeObserver.instances[0];
    act(() => observer?.trigger(true));
    expect(container.querySelector('ins.adsbygoogle')).toBeNull();
    act(() => runIdle());
    const ins = container.querySelector<HTMLElement>('ins.adsbygoogle');
    expect(ins?.dataset.adSlot).toBe('42');
    expect(ins?.dataset.adClient).toBe(CLIENT);
    expect(window.adsbygoogle).toBeUndefined();
    act(() => script()!.dispatchEvent(new Event('load')));
    expect(window.adsbygoogle).toHaveLength(1);
  });

  it('stays empty but keeps its height while far from the viewport', () => {
    mount();
    act(() => runIdle());
    expect(container.querySelector('ins')).toBeNull();
    expect(slotElement()?.style.minHeight).toBe('280px');
    expect(slotElement()?.hidden).toBe(false);
  });
});

describe('AdsToggle', () => {
  it('is on by default and turns ads off on this device', () => {
    mount();
    const toggle = container.querySelector<HTMLInputElement>('input[role="switch"]');
    expect(toggle?.checked).toBe(true);
    act(() => toggle?.click());
    expect(readAdsOff()).toBe(true);
    expect(localStorage.getItem(ADS_OFF_STORAGE_KEY)).toBe('1');
    expect(container.querySelector<HTMLInputElement>('input[role="switch"]')?.checked).toBe(false);
    expect(slotElement()?.hidden).toBe(true);
    act(() => runIdle());
    expect(script()).toBeNull();
  });

  it('turns ads back on', () => {
    localStorage.setItem(ADS_OFF_STORAGE_KEY, '1');
    mount();
    const toggle = container.querySelector<HTMLInputElement>('input[role="switch"]');
    expect(toggle?.checked).toBe(false);
    act(() => toggle?.click());
    expect(localStorage.getItem(ADS_OFF_STORAGE_KEY)).toBeNull();
    act(() => runIdle());
    expect(script()).not.toBeNull();
  });
});

describe('adsInitScript', () => {
  it('marks the root off before paint when ads are off on this device', () => {
    localStorage.setItem(ADS_OFF_STORAGE_KEY, '1');
    new Function(adsInitScript)();
    expect(document.documentElement.getAttribute(ADS_ROOT_ATTRIBUTE)).toBe('off');
  });

  it('hides slots until explicit permission is checked', () => {
    new Function(adsInitScript)();
    expect(document.documentElement.getAttribute(ADS_ROOT_ATTRIBUTE)).toBe('off');
  });
});
