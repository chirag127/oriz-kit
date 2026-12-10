// Lazy AdSense loader. The network script loads only when the first slot comes near the viewport,
// never at page load. Adapted from oriz-in src/components/AdsLoader.astro.
import { type AdGateInput, type AdGateReason, adGate, type ConnectionLike } from './flags.js';

export const ADSENSE_SCRIPT_ID = 'oriz-adsense';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export function adsenseScriptUrl(client: string): string {
  return `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
}

export function loadAdsenseScript(client: string, doc: Document = document): HTMLScriptElement {
  const existing = doc.getElementById(ADSENSE_SCRIPT_ID);
  if (existing instanceof HTMLScriptElement) {
    return existing;
  }
  const script = doc.createElement('script');
  script.id = ADSENSE_SCRIPT_ID;
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = adsenseScriptUrl(client);
  doc.head.appendChild(script);
  return script;
}

export interface LazyAdSlotOptions extends Omit<AdGateInput, 'connection'> {
  /** AdSense ad unit ID (data-ad-slot). */
  readonly slot: string;
  readonly format?: string;
  /** How far below the viewport to start loading. Default 200px. */
  readonly rootMargin?: string;
  readonly connection?: ConnectionLike | undefined;
  readonly doc?: Document;
  /** Injected for tests; defaults to window.IntersectionObserver. */
  readonly IntersectionObserverImpl?: typeof IntersectionObserver | undefined;
}

export interface LazyAdSlotHandle {
  readonly reason: AdGateReason;
  /** True once the slot has requested an ad. */
  loaded(): boolean;
  destroy(): void;
}

function readConnection(): ConnectionLike | undefined {
  if (typeof navigator === 'undefined') {
    return undefined;
  }
  return (navigator as Navigator & { connection?: ConnectionLike }).connection;
}

function fill(container: HTMLElement, options: LazyAdSlotOptions, client: string, doc: Document): void {
  loadAdsenseScript(client, doc);
  const ins = doc.createElement('ins');
  ins.className = 'adsbygoogle';
  ins.style.display = 'block';
  ins.dataset.adClient = client;
  ins.dataset.adSlot = options.slot;
  ins.dataset.adFormat = options.format ?? 'auto';
  ins.dataset.fullWidthResponsive = 'true';
  container.appendChild(ins);
  window.adsbygoogle = window.adsbygoogle || [];
  window.adsbygoogle.push({});
}

/**
 * Fills `container` with an AdSense unit when it nears the viewport, if the gate allows it.
 * When the gate says no, nothing is loaded and the container is left empty (and hidden).
 */
export function lazyLoadAdSlot(container: HTMLElement, options: LazyAdSlotOptions): LazyAdSlotHandle {
  const doc = options.doc ?? container.ownerDocument;
  const reason = adGate({ ...options, connection: options.connection ?? readConnection() });
  let loaded = false;
  let observer: IntersectionObserver | undefined;

  if (reason !== 'ok' || !options.client) {
    container.hidden = true;
    return { reason, loaded: () => false, destroy: () => undefined };
  }
  const client = options.client;
  container.hidden = false;

  const load = (): void => {
    if (loaded) return;
    loaded = true;
    observer?.disconnect();
    fill(container, options, client, doc);
  };

  const Observer =
    'IntersectionObserverImpl' in options
      ? options.IntersectionObserverImpl
      : typeof window !== 'undefined'
        ? window.IntersectionObserver
        : undefined;

  if (Observer) {
    observer = new Observer(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          load();
        }
      },
      { rootMargin: options.rootMargin ?? '200px 0px' },
    );
    observer.observe(container);
  } else {
    // No IntersectionObserver: wait for the page to finish loading so ads never compete with main content.
    const onLoad = (): void => load();
    if (doc.readyState === 'complete') {
      setTimeout(onLoad, 0);
    } else {
      window.addEventListener('load', onLoad, { once: true });
    }
  }

  return {
    reason,
    loaded: () => loaded,
    destroy: () => observer?.disconnect(),
  };
}
