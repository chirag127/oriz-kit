// Ad state on this device: the visitor's "no ads" choice, the consent ads opt-out and the connection.
// Framework-free and safe to import on the server.
import type { ConnectionLike } from './flags.js';

/** localStorage key for the visitor's choice. "1" means no ads on this device. */
export const ADS_OFF_STORAGE_KEY = 'oriz_ads_off';
/** Event dispatched on `document` after setAdsOff() changes the choice. `detail` is `{ off: boolean }`. */
export const ADS_PREFERENCE_EVENT = 'oriz:ads-preference';
/** Attribute set on `<html>`: "off" hides every slot through CSS (set early by adsInitScript). */
export const ADS_ROOT_ATTRIBUTE = 'data-oriz-ads';

// Consent key and event shared with earlier oriz sites. The kit ships no banner that writes them.
const CONSENT_STORAGE_KEY = 'oriz_consent_v1';
const CONSENT_EVENT = 'oriz:consent';

// Used only when storage is blocked, so a choice still holds for this page view.
let memoryAdsOff: boolean | null = null;
let eventConsentOptOut: boolean | null = null;

function safeStorage(): Storage | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  try {
    return window.localStorage;
  } catch {
    // Storage access throws when the browser blocks site data.
    return undefined;
  }
}

/** True when the visitor turned ads off on this device. */
export function readAdsOff(storage: Storage | undefined = safeStorage()): boolean {
  if (storage) {
    try {
      const value = storage.getItem(ADS_OFF_STORAGE_KEY);
      if (value !== null) {
        return value === '1' || value === 'true';
      }
    } catch {
      // Fall through to the in-memory choice.
    }
  }
  return memoryAdsOff ?? false;
}

/** Saves the choice and tells every listener. Returns false when storage is blocked (the choice holds until reload). */
export function setAdsOff(off: boolean, storage: Storage | undefined = safeStorage()): boolean {
  let stored = false;
  if (storage) {
    try {
      if (off) {
        storage.setItem(ADS_OFF_STORAGE_KEY, '1');
      } else {
        storage.removeItem(ADS_OFF_STORAGE_KEY);
      }
      stored = true;
    } catch {
      stored = false;
    }
  }
  memoryAdsOff = stored ? null : off;
  if (typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent<{ off: boolean }>(ADS_PREFERENCE_EVENT, { detail: { off } }));
  }
  return stored;
}

/** True when the saved consent choice (or the last `oriz:consent` event) asks for no ads. */
export function readConsentAdsOptOut(storage: Storage | undefined = safeStorage()): boolean {
  if (storage) {
    try {
      const raw = storage.getItem(CONSENT_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed === 'object' && parsed !== null) {
          return (parsed as Record<string, unknown>).adsOptOut === true;
        }
      }
    } catch {
      // Unreadable or malformed: fall through to the last event.
    }
  }
  return eventConsentOptOut ?? false;
}

/** Calls `onChange` after the ads choice, a consent choice, or another tab's storage changes. */
export function subscribeAdsState(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined;
  }
  const onConsent = (event: Event): void => {
    const detail = (event as CustomEvent<unknown>).detail;
    if (typeof detail === 'object' && detail !== null) {
      eventConsentOptOut = (detail as Record<string, unknown>).adsOptOut === true;
    }
    onChange();
  };
  const onStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key === ADS_OFF_STORAGE_KEY || event.key === CONSENT_STORAGE_KEY) {
      onChange();
    }
  };
  document.addEventListener(CONSENT_EVENT, onConsent);
  document.addEventListener(ADS_PREFERENCE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    document.removeEventListener(CONSENT_EVENT, onConsent);
    document.removeEventListener(ADS_PREFERENCE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** A copy of navigator.connection (Network Information API), or undefined where the API is missing. */
export function readConnection(): ConnectionLike | undefined {
  if (typeof navigator === 'undefined') {
    return undefined;
  }
  const connection = (navigator as Navigator & { connection?: ConnectionLike }).connection;
  if (!connection) {
    return undefined;
  }
  return { saveData: connection.saveData, effectiveType: connection.effectiveType };
}

/** CSS that hides every slot when `<html data-oriz-ads="off">`. AdsProvider renders it. */
export const ADS_HIDE_CSS = `html[${ADS_ROOT_ATTRIBUTE}="off"] [data-oriz-ad-slot]{display:none!important}`;

/**
 * Optional inline script for `<head>`. It marks `<html data-oriz-ads="off">` before first paint when the visitor
 * turned ads off, opted out in the consent banner, or is on Data Saver or 2G, so reserved slots never flash.
 * Next.js root layout: `<script dangerouslySetInnerHTML={{ __html: adsInitScript }} />`.
 */
export const adsInitScript = `(()=>{let o=false;try{const s=localStorage,v=s.getItem(${JSON.stringify(ADS_OFF_STORAGE_KEY)});o=v==='1'||v==='true';const c=JSON.parse(s.getItem(${JSON.stringify(CONSENT_STORAGE_KEY)})||'null');if(c&&c.adsOptOut===true)o=true}catch{}const n=navigator.connection;if(n&&(n.saveData||n.effectiveType==='2g'||n.effectiveType==='slow-2g'))o=true;if(o)document.documentElement.setAttribute(${JSON.stringify(ADS_ROOT_ATTRIBUTE)},'off')})()`;
