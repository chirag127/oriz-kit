'use client';

import { type AiClient, type AiClientOptions, type ChainConfig, createAiClient } from '@chirag127/oriz-ai';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  AI_CONSENT_EVENT,
  type AiSettings,
  type AiSettingsStore,
  CONSENT_KEY,
  clearAiConsent,
  defaultSettings,
  readAiConsent,
  writeAiConsent,
} from './store.js';

const noopSubscribe = () => () => undefined;

/**
 * False on the server and during hydration, true after. Gate every render-time read of `localStorage` or
 * `navigator` on it, so the static HTML and the first client render match (React error #418 otherwise).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

// The server has no localStorage, so the static HTML always shows the defaults.
const SERVER_SETTINGS: AiSettings = defaultSettings();
const serverSettings = () => SERVER_SETTINGS;

/**
 * The current settings; re-renders on every change (this tab, other tabs, synced devices). The server and the
 * hydration pass see the defaults; the stored settings show right after hydration.
 */
export function useAiSettings(store: AiSettingsStore): AiSettings {
  return useSyncExternalStore(store.subscribe, store.get, serverSettings);
}

/**
 * An oz-ai client that follows the store: every settings change reconfigures it, and every finished answer is
 * added to the local usage count.
 */
export function createSettingsClient(
  store: AiSettingsStore,
  opts: Omit<
    AiClientOptions,
    'order' | 'enabled' | 'keys' | 'models' | 'customUrl' | 'ollamaUrl' | 'timeouts' | 'retries'
  > = {},
): AiClient & { dispose(): void } {
  const chainOf = (s: AiSettings): ChainConfig => ({
    order: s.order,
    enabled: s.enabled,
    keys: s.keys,
    models: s.models,
    customUrl: s.customUrl,
    ollamaUrl: s.ollamaUrl || undefined,
    timeouts: s.timeouts,
    retries: s.retries,
  });
  const client = createAiClient({
    ...opts,
    ...chainOf(store.get()),
    onAnswer: (p) => {
      store.recordUsage(p);
      opts.onAnswer?.(p);
    },
  });
  // The English setting applies per request, so it follows the store without recreating the client.
  const chat = client.chat.bind(client);
  const stop = store.subscribe(() => client.configure(chainOf(store.get())));
  return Object.assign(client, {
    chat: (req: Parameters<AiClient['chat']>[0]) => chat({ english: store.get().english, ...req }),
    dispose: stop,
  });
}

export interface UseAiConsent {
  /** `undefined` until the user decided on this device. */
  granted: boolean | undefined;
  accept(): void;
  decline(): void;
  /** Forget the decision, so the dialog shows again. */
  reset(): void;
}

/** The once-per-device AI consent, shared by every app on the same origin (and kept in sync across tabs). */
export function useAiConsent(storage?: Storage): UseAiConsent {
  const read = useCallback(() => readAiConsent(storage)?.granted, [storage]);
  const [granted, setGranted] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    setGranted(read());
    const onChange = () => setGranted(read());
    const onStorage = (e: StorageEvent) => {
      if (e.key === CONSENT_KEY) onChange();
    };
    window.addEventListener(AI_CONSENT_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(AI_CONSENT_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [read]);
  return {
    granted,
    accept: useCallback(() => writeAiConsent(true, storage), [storage]),
    decline: useCallback(() => writeAiConsent(false, storage), [storage]),
    reset: useCallback(() => clearAiConsent(storage), [storage]),
  };
}
