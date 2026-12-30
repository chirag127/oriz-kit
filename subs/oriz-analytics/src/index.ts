/** Structural types only: no consent runtime or browser work at import time. */
export interface ConsentSnapshot {
  readonly revision: number;
  readonly decided: boolean;
  readonly choices: Readonly<Record<'analytics' | 'recording' | 'advertising', boolean>>;
}
export interface ConsentSource {
  snapshot(): ConsentSnapshot;
  subscribe(listener: (snapshot: ConsentSnapshot) => void): () => void;
}
export type AnalyticsEvent =
  | { readonly name: 'navigation'; readonly destination: 'home' | 'tools' | 'about' | 'legal' }
  | { readonly name: 'tool_action'; readonly action: 'open' | 'complete' | 'reset' }
  | { readonly name: 'theme_change'; readonly theme: 'light' | 'dark' | 'system' };
export interface AnalyticsOptions {
  consent: ConsentSource;
  pathname: string;
  routeClass: 'public' | 'sensitive' | 'children';
  ga4Id?: string;
  clarityId?: string;
  /** Explicit attestation: site/app does not target under-18s, contains no sensitive
   * surfaces, and Clarity Strict masking and cookie-consent mode are configured.
   * Never turn this on globally merely because an ID exists. */
  clarityEligible?: boolean;
}
export interface AnalyticsController { start(): void; track(event: AnalyticsEvent): boolean; destroy(): void }
type Provider = 'ga4' | 'clarity';
type VendorWindow = Window & {
  [key: `ga-disable-${string}`]: boolean | undefined;
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};
interface Entry {
  id: string; path: string; source: ConsentSource; owners: Set<object>;
  blocked: boolean; allowed: boolean; loaded: boolean; attempted: boolean;
  script?: HTMLScriptElement;
  send?: (...args: unknown[]) => void;
  disable?: (disabled: boolean) => void;
}
type Registry = Partial<Record<Provider, Entry>>;
const registryKey = Symbol.for('@chirag127/oriz-analytics/document/v1');
function registry(doc: Document): Registry {
  const host = doc as Document & { [registryKey]?: Registry };
  return host[registryKey] ?? (host[registryKey] = {});
}
function clarityUnsafe(doc: Document, win: VendorWindow): boolean {
  return Boolean(win.location.search || win.location.hash || doc.referrer || doc.querySelector('[data-clarity-unmask]'));
}
function hasExternalScript(doc: Document, provider: Provider, owned?: HTMLScriptElement): boolean {
  for (const script of doc.querySelectorAll<HTMLScriptElement>('script[src]')) {
    if (script === owned) continue;
    let host: string;
    try { host = new URL(script.src, doc.baseURI).hostname; } catch { continue; }
    const domain = provider === 'ga4' ? 'googletagmanager.com' : 'clarity.ms';
    if (host === domain || host.endsWith(`.${domain}`)) return true;
  }
  return false;
}
const deniedAds = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
function signal(provider: Provider, entry: Entry, granted: boolean): void {
  if (!entry.send) return;
  if (provider === 'ga4') {
    // Set the documented opt-out flag before the consent command can be processed.
    // https://developers.google.com/tag-platform/security/guides/privacy#disable-analytics
    entry.disable?.(!granted);
    entry.send('consent', 'update', { ...deniedAds, analytics_storage: granted ? 'granted' : 'denied' });
  } else entry.send('consentv2', { ad_Storage: 'denied', analytics_Storage: granted ? 'granted' : 'denied' });
}
function deny(provider: Provider, entry: Entry): void {
  entry.allowed = false;
  // Withdrawal cannot undo prior sends or unload executing vendor JavaScript.
  // ConsentV2 denial can leave Clarity in cookieless mode; this is not a promise
  // of zero vendor traffic after withdrawal. Local dispatch always stops.
  signal(provider, entry, false);
  if (!entry.loaded) entry.script?.remove();
}
function safePath(value: string): string | undefined {
  const path = value.split(/[?#]/, 1)[0];
  return path && /^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]*$/.test(path) ? path : undefined;
}
function minimize(event: AnalyticsEvent): Record<string, string> | undefined {
  if (!event || typeof event !== 'object') return;
  const table = {
    navigation: ['destination', ['home', 'tools', 'about', 'legal']],
    tool_action: ['action', ['open', 'complete', 'reset']],
    theme_change: ['theme', ['light', 'dark', 'system']],
  } as const;
  if (!Object.hasOwn(table, event.name)) return;
  const [key, values] = table[event.name];
  const input = event as unknown as Record<string, unknown>;
  if (Object.keys(input).length !== 2 || typeof input[key] !== 'string' || !(values as readonly string[]).includes(input[key] as string)) return;
  return { [key]: input[key] as string };
}

/** GA4 dashboard prerequisite: disable Enhanced Measurement (including history,
 * downloads, forms and outbound clicks), Google Signals, ads personalization and
 * user-provided data collection. send_page_view disables config's automatic view,
 * not dashboard features. No identify, referrer, title, input or arbitrary payload
 * API is exposed. pathname must describe a static public route, never a user ID.
 * Clarity collects its own URL/referrer: refuse URL query/hash, referrer or unmask
 * overrides at start and each activation rather than pretending that a sanitized
 * custom property hides vendor capture. Existing external vendor scripts cause
 * refusal; this cannot stop independently installed scripts or their traffic.
 * Hosts must not add unmask overrides or navigate into sensitive SPA surfaces
 * while a vendor is running; use separate documents for those surfaces. */
export function createAnalyticsController(options: AnalyticsOptions): AnalyticsController {
  const path = safePath(options.pathname);
  const ids: Partial<Record<Provider, string>> = {};
  if (typeof options.ga4Id === 'string' && /^G-[A-Z0-9]{4,32}$/.test(options.ga4Id)) ids.ga4 = options.ga4Id;
  if (typeof options.clarityId === 'string' && /^[a-z0-9]{4,32}$/.test(options.clarityId) && options.clarityEligible === true) ids.clarity = options.clarityId;
  const owner = {};
  let started = false;
  let destroyed = false;
  let unsubscribe: (() => void) | undefined;
  let doc: Document | undefined;
  let win: VendorWindow | undefined;
  const entries: Partial<Record<Provider, Entry>> = {};
  function apply(): void {
    if (!doc || !win || destroyed) return;
    const snapshot = options.consent.snapshot();
    for (const provider of ['ga4', 'clarity'] as const) {
      const entry = entries[provider];
      if (!entry || entry.blocked) continue;
      const grant = snapshot?.decided === true && snapshot.choices?.[provider === 'ga4' ? 'analytics' : 'recording'] === true;
      if (!grant) { if (entry.allowed) deny(provider, entry); continue; }
      if (entry.allowed) continue;
      if ((provider === 'clarity' && clarityUnsafe(doc, win)) || hasExternalScript(doc, provider, entry.script)) {
        entry.blocked = true;
        deny(provider, entry);
        continue;
      }
      if (entry.loaded) { entry.allowed = true; signal(provider, entry, true); continue; }
      // A withdrawn/erroring in-flight load is terminal for this document. No retries.
      if (entry.attempted) continue;
      entry.allowed = true;
      entry.attempted = true;
      if (provider === 'ga4') {
        if (win.gtag || win.dataLayer) { entry.blocked = true; entry.allowed = false; continue; }
        const layer: unknown[] = [];
        win.dataLayer = layer;
        win.gtag = function () { layer.push(arguments); };
        entry.send = win.gtag;
        entry.disable = disabled => { win![`ga-disable-${entry.id}`] = disabled; };
        entry.disable(true);
        entry.send('consent', 'default', { ...deniedAds, analytics_storage: 'denied' });
        entry.send('set', 'ads_data_redaction', true);
        entry.send('set', 'url_passthrough', false);
      } else {
        if (win.clarity) { entry.blocked = true; entry.allowed = false; continue; }
        const clarity: NonNullable<VendorWindow['clarity']> = function () { clarity.q!.push(arguments); };
        clarity.q = [];
        win.clarity = clarity;
        entry.send = (...args) => win!.clarity?.(...args);
        doc.documentElement.setAttribute('data-clarity-mask', 'true');
        signal(provider, entry, true);
      }
      const script = doc.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.src = provider === 'ga4' ? `https://www.googletagmanager.com/gtag/js?id=${entry.id}` : `https://www.clarity.ms/tag/${entry.id}`;
      entry.script = script;
      script.onload = () => {
        // Re-read consent: no stale grant/config/event after withdrawal or destroy.
        const current = options.consent.snapshot();
        if (entry.blocked || !entry.allowed || entry.owners.size === 0 || current?.decided !== true || current.choices?.[provider === 'ga4' ? 'analytics' : 'recording'] !== true) { deny(provider, entry); return; }
        entry.loaded = true;
        signal(provider, entry, true);
        if (provider === 'ga4') {
          entry.send!('js', new Date());
          entry.send!('config', entry.id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: `${win!.location.origin}${entry.path}`, page_referrer: '', page_title: '' });
        }
      };
      script.onerror = () => { entry.blocked = true; deny(provider, entry); };
      doc.head.appendChild(script);
    }
  }
  return {
    start() {
      if (started || destroyed || options.routeClass !== 'public' || !path || typeof document === 'undefined' || typeof window === 'undefined') return;
      started = true;
      doc = document;
      win = window as unknown as VendorWindow;
      const all = registry(doc);
      for (const provider of ['ga4', 'clarity'] as const) {
        const id = ids[provider];
        if (!id) continue;
        let entry = all[provider];
        if ((provider === 'clarity' && clarityUnsafe(doc, win)) || hasExternalScript(doc, provider, entry?.script)) {
          if (entry) { entry.blocked = true; deny(provider, entry); }
          continue;
        }
        if (entry && (entry.id !== id || entry.path !== path || entry.source !== options.consent)) {
          entry.blocked = true;
          deny(provider, entry);
          continue;
        }
        entry ??= all[provider] = { id, path, source: options.consent, owners: new Set(), blocked: false, allowed: false, loaded: false, attempted: false };
        entry.owners.add(owner);
        entries[provider] = entry;
      }
      unsubscribe = options.consent.subscribe(apply);
      apply();
    },
    track(event) {
      const props = minimize(event);
      const entry = entries.ga4;
      const snapshot = options.consent.snapshot();
      if (destroyed || !props || !entry || entry.blocked || !entry.allowed || !entry.loaded || snapshot?.decided !== true || snapshot.choices?.analytics !== true) return false;
      entry.send!('event', event.name, { ...props, send_to: entry.id, page_location: `${win!.location.origin}${entry.path}`, page_referrer: '', page_title: '' });
      return true;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsubscribe?.();
      for (const provider of ['ga4', 'clarity'] as const) {
        const entry = entries[provider];
        if (!entry) continue;
        entry.owners.delete(owner);
        if (entry.owners.size === 0) deny(provider, entry);
      }
    },
  };
}
