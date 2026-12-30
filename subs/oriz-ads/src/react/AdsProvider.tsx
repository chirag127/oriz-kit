'use client';
import { createContext, type ReactElement, type ReactNode, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, useLayoutEffect, useRef } from 'react';
import { type AdGateInput, type AdGateReason, adGate, isAdsSwitchedOff, isTruthyFlag } from '../flags.js';
import { createAdsenseOwner, type AdsenseOwner } from '../loader.js';
import { onIdleOrInteraction } from '../schedule.js';
import { ADS_HIDE_CSS, ADS_ROOT_ATTRIBUTE, readAdsOff, readConnection, subscribeAdsState } from '../state.js';
export interface AdsProviderProps extends Omit<AdGateInput, 'connection' | 'switchedOff'> {
  readonly autoAds?: boolean;
  readonly children?: ReactNode;
}
export interface AdsContextValue {
  readonly configured: boolean;
  readonly client: string;
  readonly mounted: boolean;
  readonly active: boolean;
  readonly ready: boolean;
  readonly reason: AdGateReason;
  requestScript(): void;
  canRequest(): boolean;
  enqueue(): (() => void) | undefined;
}
const AdsContext = createContext<AdsContextValue | null>(null);
export function useAds(): AdsContextValue | null { return useContext(AdsContext); }
const serverReason = (): AdGateReason => 'no-choice';
export function AdsProvider({ enabled, client, consent, consentRevision, routeClass, autoAds = true, children }: AdsProviderProps): ReactElement {
  const configured = isTruthyFlag(enabled) && Boolean(client);
  const [mounted, setMounted] = useState(false);
  const [idle, setIdle] = useState(false);
  const [wanted, setWanted] = useState(false);
  const input = useMemo(() => ({ enabled, client, consent, consentRevision, routeClass }), [enabled, client, consent, consentRevision, routeClass]);
  const doc = globalThis.document;
  const getReason = useCallback((): AdGateReason => readAdsOff(undefined, doc) || isAdsSwitchedOff(doc) ? 'switched-off' : adGate({ ...input, connection: readConnection(doc) }, doc), [input, doc]);
  const subscribe = useCallback((notify: () => void) => {
    const state = subscribeAdsState(notify, doc);
    const permission = consent?.subscribe(notify);
    return () => { state(); permission?.(); };
  }, [consent, doc]);
  const reason = useSyncExternalStore(subscribe, getReason, serverReason);
  const active = mounted && reason === 'ok';
  const ready = active && idle;
  useEffect(() => { setMounted(true); }, []);
  const owner = useRef<AdsenseOwner | null>(null);
  useLayoutEffect(() => {
    const current = createAdsenseOwner(input, doc);
    owner.current = current;
    return () => { current.destroy(); if (owner.current === current) owner.current = null; };
  }, [input, doc]);
  useEffect(() => {
    if (!active) { setIdle(false); return; }
    if (idle) return;
    return onIdleOrInteraction(() => { if (getReason() === 'ok') setIdle(true); });
  }, [active, idle, getReason]);
  useEffect(() => {
    if (ready && (autoAds || wanted) && getReason() === 'ok') owner.current?.request();
  }, [ready, autoAds, wanted, input, getReason]);
  useEffect(() => {
    if (!mounted || !configured) return;
    doc.documentElement.setAttribute(ADS_ROOT_ATTRIBUTE, active ? 'on' : 'off');
  }, [mounted, configured, active, doc]);
  const requestScript = useCallback(() => { if (getReason() === 'ok') setWanted(true); }, [getReason]);
  const canRequest = useCallback(() => getReason() === 'ok', [getReason]);
  const enqueue = useCallback(() => owner.current?.enqueue(), [input]);
  const value = useMemo(() => ({ configured, client: client ?? '', mounted, active, ready, reason, requestScript, canRequest, enqueue }), [configured, client, mounted, active, ready, reason, requestScript, canRequest, enqueue]);
  return <AdsContext.Provider value={value}>{configured ? <style href="oriz-ads-hide" precedence="default">{ADS_HIDE_CSS}</style> : null}{children}</AdsContext.Provider>;
}
