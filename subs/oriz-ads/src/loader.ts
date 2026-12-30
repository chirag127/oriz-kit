import { ADS_OFF_EVENT, type AdGateInput, type AdGateReason, adGate, isAdsSwitchedOff, switchAdsOff } from './flags.js';
import { readAdsOff, readConnection, subscribeAdsState } from './state.js';
export const ADSENSE_SCRIPT_ID = 'oriz-adsense';
declare global { interface Window { adsbygoogle?: unknown[]; } }
const claims = new WeakMap<Document, Map<string, number>>();
export function registerAdsClient(client: string, doc: Document): () => void {
  let clients = claims.get(doc);
  if (!clients) { clients = new Map(); claims.set(doc, clients); }
  clients.set(client, (clients.get(client) ?? 0) + 1);
  if (clients.size > 1) switchAdsOff(doc);
  return () => {
    const count = clients.get(client) ?? 0;
    if (count <= 1) clients.delete(client); else clients.set(client, count - 1);
  };
}
export function adsenseScriptUrl(client: string): string {
  return `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
}
interface ScriptState {
  script: HTMLScriptElement | null;
  phase: 'idle' | 'pending' | 'loaded' | 'terminal';
  client: string | undefined;
  owners: Set<AdsenseOwner>;
  detach: () => void;
}
const documents = new WeakMap<Document, ScriptState>();
export interface AdsenseOwner {
  reason(): AdGateReason;
  request(): HTMLScriptElement | null;
  enqueue(): (() => void) | undefined;
  destroy(): void;
  reconcile(): void;
  eligible(): boolean;
}
function stateFor(doc: Document): ScriptState {
  let state = documents.get(doc);
  if (!state) {
    state = { script: null, phase: 'idle', client: undefined, owners: new Set(), detach: () => {} };
    documents.set(doc, state);
  }
  return state;
}
function reconcile(doc: Document, state: ScriptState): void {
  for (const owner of state.owners) owner.reconcile();
  if (state.phase === 'pending' && !Array.from(state.owners).some(owner => owner.eligible())) {
    state.detach();
    state.script?.remove();
    state.script = null;
    // Removing a pending element cannot guarantee that its execution was aborted.
    state.phase = 'terminal';
  }
}
/** A mount owns permission, pending requests and a share of the document's script. */
export function createAdsenseOwner(input: AdGateInput, doc: Document): AdsenseOwner {
  const state = stateFor(doc);
  let destroyed = false;
  let wanted = false;
  const pending = new Set<() => void>();
  const waiting = new Set<() => void>();
  const reason = (): AdGateReason => readAdsOff(undefined, doc) || isAdsSwitchedOff(doc) ? 'switched-off' : adGate({ ...input, connection: input.connection ?? readConnection(doc) }, doc);
  const changed = (): void => reconcile(doc, state);
  const release = input.client ? registerAdsClient(input.client, doc) : () => {};
  const owner: AdsenseOwner = {
    reason,
    eligible: () => !destroyed && wanted && reason() === 'ok',
    reconcile: () => {
      if (destroyed || reason() !== 'ok' || state.phase === 'terminal') {
        for (const cancel of pending) cancel();
      } else if (state.phase === 'loaded' && state.script?.isConnected) {
        for (const submit of waiting) submit();
      }
    },
    request: () => {
      if (destroyed || reason() !== 'ok' || !input.client) return null;
      wanted = true;
      if (state.client && state.client !== input.client) { switchAdsOff(doc); changed(); return null; }
      // Foreign scripts are never adopted, mutated or removed, even for the same publisher.
      const scripts = doc.querySelectorAll(`script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"],#${ADSENSE_SCRIPT_ID}`);
      if (Array.from(scripts).some(element => element !== state.script)) { switchAdsOff(doc); changed(); return null; }
      if (state.phase === 'terminal') return null;
      if (state.script) return state.script;
      const script = doc.createElement('script');
      script.id = ADSENSE_SCRIPT_ID;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = adsenseScriptUrl(input.client);
      state.script = script;
      state.client = input.client;
      state.phase = 'pending';
      const loaded = (): void => {
        if (state.script !== script || state.phase !== 'pending') return;
        state.detach();
        state.phase = 'loaded';
        changed();
      };
      const failed = (): void => {
        if (state.script !== script || state.phase !== 'pending') return;
        state.detach();
        state.phase = 'terminal';
        changed();
      };
      state.detach = () => { script.removeEventListener('load', loaded); script.removeEventListener('error', failed); };
      script.addEventListener('load', loaded);
      script.addEventListener('error', failed);
      doc.head.appendChild(script);
      return script;
    },
    enqueue: () => {
      if (!owner.request() || !doc.defaultView || reason() !== 'ok') return undefined;
      const win = doc.defaultView;
      let queue: unknown[] | undefined;
      const request = {};
      const submit = (): void => {
        if (destroyed || reason() !== 'ok' || state.phase !== 'loaded' || !state.script?.isConnected) return;
        waiting.delete(submit);
        queue = win.adsbygoogle ?? (win.adsbygoogle = []);
        queue.push(request);
      };
      const cancel = (): void => {
        waiting.delete(submit);
        // A provider may replace the queue or consume this entry. Neither is reversible.
        if (win.adsbygoogle === queue && Array.isArray(queue)) {
          const index = queue.indexOf(request);
          if (index !== -1) queue.splice(index, 1);
        }
        pending.delete(cancel);
      };
      pending.add(cancel);
      waiting.add(submit);
      submit();
      return cancel;
    },
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      owner.reconcile();
      state.owners.delete(owner);
      unsubscribe(); unsubscribeConsent();
      release(); changed();
    },
  };
  state.owners.add(owner);
  const unsubscribe = subscribeAdsState(changed, doc);
  const unsubscribeConsent = input.consent?.subscribe(changed) ?? (() => {});
  changed();
  return owner;
}
const directOwners = new WeakMap<AdGateInput, WeakMap<Document, AdsenseOwner>>();
/** Permission remains subscribed after insertion; direct calls retain their owner until released. */
export function loadAdsenseScript(input: AdGateInput, doc: Document | undefined = globalThis.document): HTMLScriptElement | null {
  if (!doc) return null;
  let owners = directOwners.get(input);
  if (!owners) { owners = new WeakMap(); directOwners.set(input, owners); }
  let owner = owners.get(doc);
  if (!owner) { owner = createAdsenseOwner(input, doc); owners.set(doc, owner); }
  return owner.request();
}
/** Release only the direct caller's share; executed runtime and consumed requests cannot be undone. */
export function releaseAdsenseScript(input: AdGateInput, doc: Document | undefined = globalThis.document): void {
  if (!doc) return;
  const owners = directOwners.get(input);
  owners?.get(doc)?.destroy();
  owners?.delete(doc);
}
export interface LazyAdSlotOptions extends AdGateInput {
  readonly slot: string;
  readonly format?: string;
  readonly rootMargin?: string;
  readonly doc?: Document;
  readonly IntersectionObserverImpl?: typeof IntersectionObserver | undefined;
}
export interface LazyAdSlotHandle {
  readonly reason: AdGateReason;
  loaded(): boolean;
  destroy(): void;
}
export function lazyLoadAdSlot(container: HTMLElement, options: LazyAdSlotOptions): LazyAdSlotHandle {
  const doc = options.doc ?? container.ownerDocument;
  const win = doc.defaultView;
  const owner = createAdsenseOwner(options, doc);
  let loaded = false;
  let destroyed = false;
  let observer: IntersectionObserver | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gate = owner.reason;
  const cancel = (): void => {
    observer?.disconnect(); observer = undefined;
    clearTimeout(timer); timer = undefined;
    win?.removeEventListener('load', load);
  };
  const changed = (): void => {
    if (destroyed) return;
    if (gate() !== 'ok') { cancel(); loaded = false; container.hidden = true; container.replaceChildren(); }
    else { container.hidden = false; schedule(); }
  };
  function load(): void {
    if (destroyed || loaded || gate() !== 'ok') { changed(); return; }
    cancel();
    if (!owner.request() || !win || !options.client) return;
    const ins = doc.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.dataset.adClient = options.client;
    ins.dataset.adSlot = options.slot;
    ins.dataset.adFormat = options.format ?? 'auto';
    ins.dataset.fullWidthResponsive = 'true';
    container.appendChild(ins);
    if (!owner.enqueue()) { ins.remove(); return; }
    loaded = true;
  }
  function schedule(): void {
    if (loaded || observer || timer !== undefined) return;
    const Observer = 'IntersectionObserverImpl' in options ? options.IntersectionObserverImpl : win?.IntersectionObserver;
    if (Observer) {
      observer = new Observer(entries => { if (entries.some(entry => entry.isIntersecting)) load(); }, { rootMargin: options.rootMargin ?? '200px 0px' });
      observer.observe(container);
    } else if (doc.readyState === 'complete') timer = setTimeout(load, 0);
    else win?.addEventListener('load', load, { once: true });
  }
  const unsubscribe = subscribeAdsState(changed, doc);
  const unsubscribeConsent = options.consent?.subscribe(changed) ?? (() => {});
  doc.addEventListener(ADS_OFF_EVENT, changed);
  changed();
  return { get reason() { return gate(); }, loaded: () => loaded, destroy: () => {
    destroyed = true; cancel(); unsubscribe(); unsubscribeConsent(); doc.removeEventListener(ADS_OFF_EVENT, changed); owner.destroy(); container.hidden = true; container.replaceChildren();
    // Removing local markup cannot unload an already executed provider runtime.
  } };
}
