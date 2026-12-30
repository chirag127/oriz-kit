// Framework-free gate; importing this module never contacts a provider.
export interface AdConsentSnapshot {
  readonly revision: number;
  readonly decided: boolean;
  readonly choices: Readonly<Record<'analytics' | 'recording' | 'advertising', boolean>>;
}
/** Structural subset of oriz-consent's controller. It owns expiry/date validation. */
export interface AdConsentSource {
  snapshot(): AdConsentSnapshot;
  subscribe(listener: (snapshot: AdConsentSnapshot) => void): () => void;
}
export type AdRouteClass = 'public' | 'sensitive' | 'children';
export interface ConnectionLike {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
}
export interface AdGateInput {
  readonly enabled: string | boolean | undefined;
  readonly client: string | undefined;
  readonly consent?: AdConsentSource | undefined;
  readonly consentRevision: number;
  readonly routeClass: AdRouteClass;
  readonly connection?: ConnectionLike | undefined;
  readonly switchedOff?: boolean;
}
export type AdGateReason = 'switched-off' | 'disabled' | 'no-client' | 'no-choice' | 'opted-out' | 'restricted-route' | 'slow-connection' | 'ok';
export const ADS_OFF_EVENT = 'oriz:ads-off';
declare global { interface Window { __orizAdsOff?: boolean; } }
export function isTruthyFlag(value: string | boolean | undefined | null): boolean {
  return value === true || value === 'true' || value === '1';
}
export function isAdsSwitchedOff(doc: Document | undefined = globalThis.document): boolean {
  return doc?.defaultView?.__orizAdsOff === true || doc?.querySelector('meta[name="oriz-ads"]')?.getAttribute('content')?.trim().toLowerCase() === 'off';
}
export function switchAdsOff(doc: Document | undefined = globalThis.document): void {
  if (doc?.defaultView) doc.defaultView.__orizAdsOff = true;
  doc?.documentElement.setAttribute('data-oriz-ads', 'off');
  doc?.dispatchEvent(new Event(ADS_OFF_EVENT));
}
export function isSlowConnection(connection: ConnectionLike | undefined): boolean {
  return connection?.saveData === true || connection?.effectiveType === '2g' || connection?.effectiveType === 'slow-2g';
}
export function adGate(input: AdGateInput, doc: Document | undefined = globalThis.document): AdGateReason {
  if (input.switchedOff === true || isAdsSwitchedOff(doc)) return 'switched-off';
  if (!isTruthyFlag(input.enabled)) return 'disabled';
  if (!input.client || !/^ca-pub-\d+$/.test(input.client)) return 'no-client';
  if (input.routeClass !== 'public') return 'restricted-route';
  let snapshot: AdConsentSnapshot | undefined;
  try { snapshot = input.consent?.snapshot(); } catch { return 'no-choice'; }
  if (!Number.isSafeInteger(input.consentRevision) || input.consentRevision < 1 ||
      snapshot?.revision !== input.consentRevision || snapshot.decided !== true ||
      typeof snapshot.choices?.analytics !== 'boolean' || typeof snapshot.choices?.recording !== 'boolean' ||
      typeof snapshot.choices?.advertising !== 'boolean') return 'no-choice';
  if (snapshot.choices.advertising !== true) return 'opted-out';
  if (isSlowConnection(input.connection)) return 'slow-connection';
  return 'ok';
}
export function shouldShowAds(input: AdGateInput): boolean { return adGate(input) === 'ok'; }
