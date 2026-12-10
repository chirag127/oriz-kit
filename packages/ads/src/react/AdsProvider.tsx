'use client';

import {
  createContext,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { type AdGateReason, adGate, type ConnectionLike, isTruthyFlag } from '../flags.js';
import { loadAdsenseScript } from '../loader.js';
import { onIdleOrInteraction } from '../schedule.js';
import {
  ADS_HIDE_CSS,
  ADS_ROOT_ATTRIBUTE,
  readAdsOff,
  readConnection,
  readConsentAdsOptOut,
  subscribeAdsState,
} from '../state.js';

export interface AdsProviderProps {
  /** Global off switch, usually process.env.NEXT_PUBLIC_ADS_ENABLED. Only "true", "1" or true turn ads on. */
  readonly enabled: string | boolean | undefined;
  /** AdSense publisher ID, for example ca-pub-XXXXXXXXXXXXXXXX. Empty means no ads. */
  readonly client: string | undefined;
  /**
   * Load the AdSense script after idle or first interaction even when no slot is near the viewport, so
   * Auto ads (set up in the AdSense dashboard) can place themselves. False loads it only for a near slot.
   * Default true.
   */
  readonly autoAds?: boolean;
  readonly children?: ReactNode;
}

export interface AdsContextValue {
  /** The off switch is on and a client is set, so slots reserve space in the static HTML. */
  readonly configured: boolean;
  readonly client: string;
  /** False during the static HTML and hydration; device checks run only after mount. */
  readonly mounted: boolean;
  /** Every check passes on this device: switch, client, no opt-out, no Data Saver or 2G. */
  readonly active: boolean;
  /** Active, and the browser was idle or the visitor interacted. Slots may fill now. */
  readonly ready: boolean;
  readonly reason: AdGateReason;
  /** Asks for the AdSense script. It loads once `ready` is true. */
  requestScript(): void;
}

const AdsContext = createContext<AdsContextValue | null>(null);

/** The ads state from the nearest AdsProvider, or null outside one. */
export function useAds(): AdsContextValue | null {
  return useContext(AdsContext);
}

const getServerFalse = (): boolean => false;
const getAdsOff = (): boolean => readAdsOff();
const getConsentOptOut = (): boolean => readConsentAdsOptOut();

/**
 * Decides once per page whether ads may load and loads adsbygoogle.js after idle or first interaction.
 * The script is never part of the static HTML. Put it in the root layout around the page content.
 */
export function AdsProvider({ enabled, client, autoAds = true, children }: AdsProviderProps): ReactElement {
  const configured = isTruthyFlag(enabled) && Boolean(client);
  const adsOff = useSyncExternalStore(subscribeAdsState, getAdsOff, getServerFalse);
  const consentOptOut = useSyncExternalStore(subscribeAdsState, getConsentOptOut, getServerFalse);
  const [mounted, setMounted] = useState(false);
  const [connection, setConnection] = useState<ConnectionLike | undefined>(undefined);
  const [idle, setIdle] = useState(false);
  const [wanted, setWanted] = useState(false);

  useEffect(() => {
    setConnection(readConnection());
    setMounted(true);
  }, []);

  const reason = adGate({
    enabled,
    client,
    consent: { adsOptOut: adsOff || consentOptOut },
    connection,
  });
  const active = mounted && reason === 'ok';
  const ready = active && idle;

  useEffect(() => {
    if (!active || idle) return;
    return onIdleOrInteraction(() => setIdle(true));
  }, [active, idle]);

  useEffect(() => {
    if (ready && client && (autoAds || wanted)) {
      loadAdsenseScript(client);
    }
  }, [ready, client, autoAds, wanted]);

  useEffect(() => {
    if (!mounted || !configured) return;
    document.documentElement.setAttribute(ADS_ROOT_ATTRIBUTE, active ? 'on' : 'off');
  }, [mounted, configured, active]);

  const requestScript = useCallback(() => setWanted(true), []);
  const value = useMemo<AdsContextValue>(
    () => ({ configured, client: client ?? '', mounted, active, ready, reason, requestScript }),
    [configured, client, mounted, active, ready, reason, requestScript],
  );

  return (
    <AdsContext.Provider value={value}>
      {configured ? (
        <style href="oriz-ads-hide" precedence="default">
          {ADS_HIDE_CSS}
        </style>
      ) : null}
      {children}
    </AdsContext.Provider>
  );
}
