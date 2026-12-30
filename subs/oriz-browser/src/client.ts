export type ThemeChoice = 'light' | 'dark' | 'system';

const KEY = 'theme';

/** Read the stored theme choice. Missing, invalid or blocked storage means "light". */
export function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'light';
  } catch {
    return 'light';
  }
}

/**
 * Persist under the shared local-data lock without overwriting a newer stored value.
 * False means no preference was saved; there is no unlocked fallback.
 * An optional signal invalidates a pending choice before it can write.
 */
export async function writeTheme(choice: ThemeChoice, signal?: AbortSignal): Promise<boolean> {
  try {
    const captured = localStorage.getItem(KEY);
    const locks = globalThis.navigator?.locks;
    if (!locks || signal?.aborted) return false;
    return await locks.request('oriz-notes-write', { mode: 'exclusive', ifAvailable: true }, (lock) => {
      if (!lock || signal?.aborted || localStorage.getItem(KEY) !== captured) return false;
      localStorage.setItem(KEY, choice);
      return true;
    });
  } catch {
    return false;
  }
}

export function resolveDark(choice: ThemeChoice, systemDark: boolean): boolean {
  return choice === 'dark' || (choice === 'system' && systemDark);
}

export function applyTheme(root: HTMLElement, choice: ThemeChoice, systemDark: boolean): void {
  renderTheme(root, choice, systemDark);
  notifyTheme(root.ownerDocument, choice);
}

const themeNotifications = new WeakMap<Document, Event>();

function notifyTheme(doc: Document, choice: ThemeChoice, ownNotifications?: WeakSet<Event>): void {
  const Event = doc.defaultView?.CustomEvent;
  if (!Event) return;
  const previous = themeNotifications.get(doc);
  previous?.stopImmediatePropagation();
  const event = new Event('oriz-theme-change', { detail: choice });
  ownNotifications?.add(event);
  themeNotifications.set(doc, event);
  try {
    doc.dispatchEvent(event);
  } finally {
    if (previous) themeNotifications.set(doc, previous);
    else themeNotifications.delete(doc);
  }
}

function renderTheme(root: HTMLElement, choice: ThemeChoice, systemDark: boolean): void {
  const dark = resolveDark(choice, systemDark);
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  for (const meta of root.ownerDocument.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = dark ? '#111820' : '#f7f5f0';
  }
}

/**
 * Inline <head> script that sets the `dark` class before first paint. Astro BaseLayout inlines the same code.
 * React sites: `<script dangerouslySetInnerHTML={{ __html: themeInitScript }} />`.
 */
export const themeInitScript =
  "(()=>{let s=null;try{s=localStorage.getItem('theme')}catch{}const d=s==='dark'||(s==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);const r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light';for(const m of document.querySelectorAll('meta[name=\"theme-color\"]'))m.content=d?'#111820':'#f7f5f0'})();";

/**
 * Wires the shell header: theme choice buttons ([data-theme-choice]), and closing open menus
 * (details[data-oriz-menu]) on outside click, focus departure or Escape. Top-level menus are exclusive;
 * nested phone disclosures retain their native behavior. Astro Header and React OrizHeader both call it.
 * Returns a cleanup function.
 */
export function initShellMenus(doc: Document = document): () => void {
  const root = doc.documentElement;
  const media = doc.defaultView?.matchMedia('(prefers-color-scheme: dark)');
  let choice = readTheme();
  let generation = 0;
  let active = true;
  let pending: AbortController | undefined;
  const ownNotifications = new WeakSet<Event>();
  const announce = (message: string) => {
    for (const status of doc.querySelectorAll<HTMLElement>('[data-oriz-theme-status]')) {
      status.textContent = message;
    }
  };
  const sync = () => {
    renderTheme(root, choice, media?.matches ?? false);
    for (const b of doc.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')) {
      b.setAttribute('aria-pressed', String(b.dataset.themeChoice === choice));
    }
  };
  const choose = async (e: Event) => {
    const t = e.target as Element | null;
    const b = typeof t?.closest === 'function' ? t.closest<HTMLButtonElement>('[data-theme-choice]') : null;
    const selected = b?.dataset.themeChoice;
    if (!b || (selected !== 'light' && selected !== 'dark' && selected !== 'system')) return;
    pending?.abort();
    const controller = new AbortController();
    const action = ++generation;
    pending = controller;
    choice = selected;
    sync();
    announce('Theme applied to this page. Saving preference…');
    const menu = b.closest('details');
    menu?.removeAttribute('open');
    menu?.querySelector<HTMLElement>('summary')?.focus();
    if (!active || action !== generation || controller.signal.aborted) return;
    notifyTheme(doc, selected, ownNotifications);
    if (!active || action !== generation || controller.signal.aborted) return;
    const saved = await writeTheme(selected, controller.signal);
    if (!active || action !== generation) return;
    pending = undefined;
    announce(
      saved
        ? 'Theme preference saved.'
        : 'Theme applied to this page only. The preference could not be saved. Try again.',
    );
  };
  const onThemeChange = (e: Event) => {
    if (ownNotifications.has(e)) return;
    const selected = (e as CustomEvent<ThemeChoice>).detail;
    if (selected !== 'light' && selected !== 'dark' && selected !== 'system') return;
    ++generation;
    pending?.abort();
    pending = undefined;
    choice = selected;
    sync();
    announce('Theme updated on this page.');
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    try {
      if (e.storageArea !== localStorage) return;
    } catch {
      return;
    }
    ++generation;
    pending?.abort();
    pending = undefined;
    choice = readTheme();
    sync();
    announce('Theme preference updated in another tab.');
    notifyTheme(doc, choice, ownNotifications);
  };
  const selector = 'details[data-oriz-menu]';
  const closeOutside = (target: Node | null) => {
    // Snapshot visibility before closing parents: visible children must close too, while a current
    // group inside a closed phone menu must keep its initial expansion for the next opening.
    const visible = [...doc.querySelectorAll<HTMLDetailsElement>(`${selector}[open]`)]
      .filter((menu) => !menu.parentElement?.closest('details:not([open])'));
    for (const menu of visible) {
      if (!menu.contains(target)) menu.open = false;
    }
  };
  const outside = (e: Event) => closeOutside(e.target as Node | null);
  const onFocusOut = (e: FocusEvent) => {
    if (e.relatedTarget) closeOutside(e.relatedTarget as Node);
    else queueMicrotask(() => {
      if (active) closeOutside(doc.activeElement);
    });
  };
  const closePeers = (menu: HTMLDetailsElement) => {
    if (menu.parentElement?.closest(selector)) return;
    const scope = menu.closest('[data-oriz-header]') ?? doc;
    for (const peer of scope.querySelectorAll<HTMLDetailsElement>(`${selector}[open]`)) {
      if (peer !== menu && !peer.parentElement?.closest(selector)) peer.open = false;
    }
  };
  const onToggle = (e: Event) => {
    const menu = e.target as HTMLDetailsElement;
    if (menu.matches?.(selector) && menu.open) closePeers(menu);
  };
  const onSummaryClick = (e: Event) => {
    const target = e.target as Element | null;
    const summary = target?.closest?.('summary');
    const menu = summary?.parentElement as HTMLDetailsElement | null;
    if (menu?.matches(selector) && !menu.open) closePeers(menu);
  };
  const onEscape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const target = e.target as Element | null;
    const focused = target?.closest ? target : doc.activeElement;
    let menu = focused?.closest<HTMLDetailsElement>(`${selector}[open]`);
    // A document-level Escape (no focused control) may dismiss the one top-level menu.
    if (!menu && (!focused || focused === doc.body || focused === doc.documentElement)) {
      menu = doc.querySelector<HTMLDetailsElement>(`${selector}[open]`);
    }
    if (!menu) return;
    e.preventDefault();
    menu.open = false;
    menu.querySelector<HTMLElement>(':scope > summary')?.focus();
  };
  sync();
  doc.addEventListener('oriz-theme-change', onThemeChange);
  media?.addEventListener('change', sync);
  doc.defaultView?.addEventListener('storage', onStorage);
  doc.addEventListener('click', choose);
  // Inspect visibility before the summary's native default action opens its parent.
  doc.addEventListener('click', outside, true);
  doc.addEventListener('keydown', onEscape);
  doc.addEventListener('focusout', onFocusOut);
  doc.addEventListener('toggle', onToggle, true);
  doc.addEventListener('click', onSummaryClick);
  return () => {
    active = false;
    ++generation;
    pending?.abort();
    doc.removeEventListener('oriz-theme-change', onThemeChange);
    media?.removeEventListener('change', sync);
    doc.defaultView?.removeEventListener('storage', onStorage);
    doc.removeEventListener('click', choose);
    doc.removeEventListener('click', outside, true);
    doc.removeEventListener('keydown', onEscape);
    doc.removeEventListener('focusout', onFocusOut);
    doc.removeEventListener('toggle', onToggle, true);
    doc.removeEventListener('click', onSummaryClick);
  };
}

/** Indexes of labels that contain every word of the query, in order of the input list. */
export function filterPalette(labels: readonly string[], query: string): number[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const out: number[] = [];
  labels.forEach((label, i) => {
    const l = label.toLowerCase();
    if (words.every((w) => l.includes(w))) out.push(i);
  });
  return out;
}

// ---- Ads (FR-87). Ads stay off unless PUBLIC_ADS_ENABLED=true, PUBLIC_ADSENSE_CLIENT is set and the visitor consented.

export const ADS_CONSENT_KEY = 'oriz_consent_v1';
const ADS_CONSENT_VERSION = 1;
const ADS_CONSENT_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

/** Build time check: render the slot markup only when the flag is exactly "true" or "1" and a client ID is set. */
export function adsConfigured(enabled: unknown, client: unknown): boolean {
  const on = enabled === true || enabled === 'true' || enabled === '1';
  return on && typeof client === 'string' && /^ca-pub-\d+$/.test(client.trim());
}

/**
 * Run time check on the stored consent value (the `oriz_consent_v1` JSON). The kit no longer ships a banner that writes it.
 * No choice, a stale choice, bad JSON or an ads opt-out all mean "do not load ads".
 */
export function adsConsentAllows(raw: string | null | undefined, now: number = Date.now()): boolean {
  if (!raw) return false;
  try {
    const c = JSON.parse(raw) as { version?: unknown; updatedAt?: unknown; adsOptOut?: unknown };
    if (c.version !== ADS_CONSENT_VERSION || typeof c.updatedAt !== 'string') return false;
    const at = Date.parse(c.updatedAt);
    if (Number.isNaN(at) || now - at > ADS_CONSENT_MAX_AGE_MS) return false;
    return c.adsOptOut === false;
  } catch {
    return false;
  }
}

/** CSS selector for areas where no ad may render: tool sections and anything marked `data-oriz-tool`. */
export const AD_FORBIDDEN_AREA = '[data-oriz-tool], [role="application"], form, dialog';

export function adsScriptUrl(client: string): string {
  return `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
}

// ---- Analytics (FR-85). Only the Cloudflare Web Analytics beacon: anonymous, sets no cookies, so it needs no
// consent step or banner (owner decision 2026-12-20). GA4, PostHog and the consent banner were removed.

export const CF_BEACON_URL = 'https://static.cloudflareinsights.com/beacon.min.js';

/** Cloudflare Web Analytics needs a non-empty token (PUBLIC_CF_BEACON). */
export function cfBeaconConfigured(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{8,}$/.test(token.trim());
}
