'use client';

import { useSyncExternalStore } from 'react';
import type { ConsentChoice, ConsentFlags } from '../choice.js';
import {
  acceptConsent,
  getConsentSnapshot,
  openConsentSettings,
  rejectConsent,
  saveConsent,
  subscribeConsent,
} from '../store.js';

export interface ConsentState {
  /** The stored choice, or null when the visitor has not chosen (or before hydration). */
  readonly choice: ConsentChoice | null;
  /** False during server rendering and hydration, true once the stored choice has been read. */
  readonly ready: boolean;
  readonly accept: () => ConsentChoice;
  readonly reject: () => ConsentChoice;
  readonly save: (flags: ConsentFlags) => ConsentChoice;
  /** Reopens the consent banner. */
  readonly openSettings: () => void;
}

// The server has no storage, so its snapshot is "unknown"; the client reads the real choice after hydration.
const getServerSnapshot = (): ConsentChoice | null | undefined => undefined;

/** Reads the consent choice and re-renders when it changes in this tab or another tab. */
export function useConsent(): ConsentState {
  const snapshot = useSyncExternalStore<ConsentChoice | null | undefined>(
    subscribeConsent,
    getConsentSnapshot,
    getServerSnapshot,
  );
  return {
    choice: snapshot ?? null,
    ready: snapshot !== undefined,
    accept: acceptConsent,
    reject: rejectConsent,
    save: saveConsent,
    openSettings: openConsentSettings,
  };
}
