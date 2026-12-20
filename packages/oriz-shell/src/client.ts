export type ThemeChoice = 'light' | 'dark' | 'system';

const KEY = 'theme';

/** Read the stored theme choice. Missing or blocked storage means "system". */
export function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Store the choice. "system" removes the key so the OS setting wins. */
export function writeTheme(choice: ThemeChoice): void {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
}

export function resolveDark(choice: ThemeChoice, systemDark: boolean): boolean {
  return choice === 'dark' || (choice === 'system' && systemDark);
}

export function applyTheme(root: HTMLElement, choice: ThemeChoice, systemDark: boolean): void {
  root.classList.toggle('dark', resolveDark(choice, systemDark));
}

/**
 * Inline <head> script that sets the `dark` class before first paint. Astro BaseLayout inlines the same code.
 * React sites: `<script dangerouslySetInnerHTML={{ __html: themeInitScript }} />`.
 */
export const themeInitScript =
  "(()=>{let s=null;try{s=localStorage.getItem('theme')}catch{}const d=s==='dark'||(s!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)})();";

/**
 * Wires the shell header: theme choice buttons ([data-theme-choice]), and closing open menus
 * (details[data-oriz-menu]) on an outside click or Escape. Astro Header and React OrizHeader both call it.
 * Returns a cleanup function.
 */
export function initShellMenus(doc: Document = document): () => void {
  const root = doc.documentElement;
  const media = doc.defaultView?.matchMedia('(prefers-color-scheme: dark)');
  const sync = () => {
    const choice = readTheme();
    applyTheme(root, choice, media?.matches ?? false);
    for (const b of doc.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')) {
      b.setAttribute('aria-pressed', String(b.dataset.themeChoice === choice));
    }
  };
  const choose = (e: Event) => {
    const t = e.target as Element | null;
    const b = typeof t?.closest === 'function' ? t.closest<HTMLButtonElement>('[data-theme-choice]') : null;
    if (!b) return;
    writeTheme(b.dataset.themeChoice as ThemeChoice);
    sync();
    b.closest('details')?.removeAttribute('open');
  };
  const outside = (e: Event) => {
    for (const d of doc.querySelectorAll('details[data-oriz-menu][open]')) {
      if (!d.contains(e.target as Node)) d.removeAttribute('open');
    }
  };
  const onEscape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    for (const d of doc.querySelectorAll('details[data-oriz-menu][open]')) {
      d.removeAttribute('open');
      d.querySelector<HTMLElement>('summary')?.focus();
    }
  };
  sync();
  media?.addEventListener('change', sync);
  doc.addEventListener('click', choose);
  doc.addEventListener('click', outside);
  doc.addEventListener('keydown', onEscape);
  return () => {
    media?.removeEventListener('change', sync);
    doc.removeEventListener('click', choose);
    doc.removeEventListener('click', outside);
    doc.removeEventListener('keydown', onEscape);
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
