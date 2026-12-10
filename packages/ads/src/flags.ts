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
  /** Site flag, usually import.meta.env.PUBLIC_ADS_ENABLED. */
  readonly enabled: string | boolean | undefined;
  /** Network client ID, for example ca-pub-XXXXXXXX. Empty means no ads. */
  readonly client: string | undefined;
  /** The visitor's consent choice; adsOptOut true means no ads. Null means no choice yet. */
  readonly consent?: { readonly adsOptOut: boolean } | null;
  /** Show ads before the visitor has made a consent choice. Default false. */
  readonly allowBeforeChoice?: boolean;
  readonly connection?: ConnectionLike | undefined;
}

export type AdGateReason = 'disabled' | 'no-client' | 'no-choice' | 'opted-out' | 'slow-connection' | 'ok';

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
