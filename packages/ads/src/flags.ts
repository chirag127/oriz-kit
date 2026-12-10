// Ad flags. Ads are off unless a flag is exactly "true" or "1" (same rule as oriz-in src/lib/site.ts).

export function isTruthyFlag(value: string | boolean | undefined | null): boolean {
  return value === true || value === 'true' || value === '1';
}

/** Minimal shape of navigator.connection (Network Information API; not in every browser). */
export interface ConnectionLike {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
}

export interface AdGateInput {
  /** Site flag, usually process.env.NEXT_PUBLIC_ADS_ENABLED. */
  readonly enabled: string | boolean | undefined;
  /** Network client ID, for example ca-pub-XXXXXXXX. Empty means no ads. */
  readonly client: string | undefined;
  /** The visitor's consent choice; adsOptOut true means no ads. Null means no choice yet. */
  readonly consent?: { readonly adsOptOut: boolean } | null;
  /** Show ads before the visitor has made a consent choice. Default false. */
  readonly allowBeforeChoice?: boolean;
  readonly connection?: ConnectionLike | undefined;
  /** Global off switch. When true, no ad loads anywhere. Defaults to `isAdsSwitchedOff()`. */
  readonly switchedOff?: boolean;
}

export type AdGateReason =
  | 'switched-off'
  | 'disabled'
  | 'no-client'
  | 'no-choice'
  | 'opted-out'
  | 'slow-connection'
  | 'ok';

/** Event dispatched on `document` when the global off switch is turned on. */
export const ADS_OFF_EVENT = 'oriz:ads-off';

declare global {
  interface Window {
    /** Global ads off switch (set by `switchAdsOff()` or an inline script before the app loads). */
    __orizAdsOff?: boolean;
  }
}

/**
 * True when the global off switch is on: `window.__orizAdsOff === true`, or a
 * `<meta name="oriz-ads" content="off">` tag in the page (lets a site turn ads off with one HTML change).
 */
export function isAdsSwitchedOff(doc: Document | undefined = globalThis.document): boolean {
  if (typeof window !== 'undefined' && window.__orizAdsOff === true) {
    return true;
  }
  const meta = doc?.querySelector?.('meta[name="oriz-ads"]');
  return meta?.getAttribute('content')?.trim().toLowerCase() === 'off';
}

/** Turns ads off for the rest of the page view. Mounted slots stop and hide. */
export function switchAdsOff(doc: Document | undefined = globalThis.document): void {
  if (typeof window !== 'undefined') {
    window.__orizAdsOff = true;
  }
  doc?.dispatchEvent(new Event(ADS_OFF_EVENT));
}

const SLOW_TYPES = new Set(['slow-2g', '2g']);

/** Ads stay off on Data Saver and on 2G connections ("off on slow phones"). */
export function isSlowConnection(connection: ConnectionLike | undefined): boolean {
  if (!connection) {
    return false;
  }
  return connection.saveData === true || SLOW_TYPES.has(connection.effectiveType ?? '');
}

/** Decides whether an ad may load, with the reason so callers can log or test it. */
export function adGate(input: AdGateInput): AdGateReason {
  if (input.switchedOff ?? isAdsSwitchedOff()) {
    return 'switched-off';
  }
  if (!isTruthyFlag(input.enabled)) {
    return 'disabled';
  }
  if (!input.client) {
    return 'no-client';
  }
  if (input.consent?.adsOptOut) {
    return 'opted-out';
  }
  if (!input.consent && !input.allowBeforeChoice) {
    return 'no-choice';
  }
  if (isSlowConnection(input.connection)) {
    return 'slow-connection';
  }
  return 'ok';
}

export function shouldShowAds(input: AdGateInput): boolean {
  return adGate(input) === 'ok';
}
