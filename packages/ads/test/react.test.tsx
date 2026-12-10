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
} from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLIENT = 'ca-pub-123';

// Manual idle queue so each test decides when the browser is "idle".
let idleQueue: Array<() => void> = [];
function runIdle(): void {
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

beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.removeAttribute(ADS_ROOT_ATTRIBUTE);
  localStorage.clear();
  delete window.adsbygoogle;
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

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
});

function App(props: Partial<AdsProviderProps>): React.ReactElement {
  return (
    <AdsProvider enabled="true" client={CLIENT} {...props}>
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

  it('respects the consent ads opt-out from the oriz:consent event', () => {
    mount();
    act(() => {
      document.dispatchEvent(new CustomEvent('oriz:consent', { detail: { adsOptOut: true } }));
    });
    act(() => runIdle());
    expect(script()).toBeNull();
    expect(slotElement()?.hidden).toBe(true);
    // The visitor changes their mind: ads come back without a reload.
    act(() => {
      document.dispatchEvent(new CustomEvent('oriz:consent', { detail: { adsOptOut: false } }));
    });
    expect(slotElement()?.hidden).toBe(false);
    act(() => runIdle());
    expect(script()).not.toBeNull();
  });

  it('respects a stored consent ads opt-out', () => {
    localStorage.setItem('oriz_consent_v1', JSON.stringify({ version: 1, updatedAt: '2026-12-10', adsOptOut: true }));
    mount();
    act(() => runIdle());
    expect(script()).toBeNull();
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

  it('leaves the root alone when ads are allowed', () => {
    new Function(adsInitScript)();
    expect(document.documentElement.hasAttribute(ADS_ROOT_ATTRIBUTE)).toBe(false);
  });
});
