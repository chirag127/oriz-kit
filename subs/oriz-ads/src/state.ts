// Device-level veto and connection state. Purpose consent is supplied explicitly.
// Framework-free and safe to import on the server.
import { ADS_OFF_EVENT, type ConnectionLike } from './flags.js';

/** localStorage key for the visitor's choice. "1" means no ads on this device. */
export const ADS_OFF_STORAGE_KEY = 'oriz_ads_off';
/** Event dispatched on `document` after setAdsOff() changes the choice. `detail` is `{ off: boolean }`. */
export const ADS_PREFERENCE_EVENT = 'oriz:ads-preference';
/** Attribute set on `<html>`: "off" hides every slot through CSS (set early by adsInitScript). */
export const ADS_ROOT_ATTRIBUTE = 'data-oriz-ads';


// Used only when storage is blocked, so a choice still holds for this page view.
const memoryAdsOff = new WeakMap<Document, boolean>();
let serverAdsOff = false;

function safeStorage(doc: Document | undefined): Storage | undefined {
  try {
    return doc?.defaultView?.localStorage;
  } catch {
    // Storage access throws when the browser blocks site data.
    return undefined;
  }
}

/** True when the visitor turned ads off on this device. */
export function readAdsOff(storage?: Storage, doc: Document | undefined = globalThis.document): boolean {
  storage ??= safeStorage(doc);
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
  return doc ? memoryAdsOff.get(doc) ?? false : serverAdsOff;
}

/** Saves the choice and tells every listener. Returns false when storage is blocked (the choice holds until reload). */
export function setAdsOff(off: boolean, storage?: Storage, doc: Document | undefined = globalThis.document): boolean {
  storage ??= safeStorage(doc);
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
  if (doc) {
    if (stored) memoryAdsOff.delete(doc); else memoryAdsOff.set(doc, off);
    const EventImpl = doc.defaultView?.CustomEvent ?? CustomEvent;
    doc.dispatchEvent(new EventImpl(ADS_PREFERENCE_EVENT, { detail: { off } }));
  } else serverAdsOff = stored ? false : off;
  return stored;
}

/** Device and global switches only; purpose permission comes from the consent controller. */
export function subscribeAdsState(onChange: () => void, doc: Document | undefined = globalThis.document): () => void {
  const win = doc?.defaultView;
  if (!win || !doc) return () => undefined;
  const onStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key === ADS_OFF_STORAGE_KEY) onChange();
  };
  doc.addEventListener(ADS_OFF_EVENT, onChange);
  doc.addEventListener(ADS_PREFERENCE_EVENT, onChange);
  win.addEventListener('storage', onStorage);
  return () => {
    doc.removeEventListener(ADS_OFF_EVENT, onChange);
    doc.removeEventListener(ADS_PREFERENCE_EVENT, onChange);
    win.removeEventListener('storage', onStorage);
  };
}

/** A copy of navigator.connection (Network Information API), or undefined where the API is missing. */
export function readConnection(doc: Document | undefined = globalThis.document): ConnectionLike | undefined {
  const connection = (doc?.defaultView?.navigator as (Navigator & { connection?: ConnectionLike }) | undefined)?.connection;
  if (!connection) {
    return undefined;
  }
  return { saveData: connection.saveData, effectiveType: connection.effectiveType };
}

/** CSS that hides every slot when `<html data-oriz-ads="off">`. AdsProvider renders it. */
export const ADS_HIDE_CSS = `html[${ADS_ROOT_ATTRIBUTE}="off"] [data-oriz-ad-slot]{display:none!important}`;

/**
 * Optional inline script for `<head>`. It hides reserved slots until current purpose permission is checked.
 * Next.js root layout: `<script dangerouslySetInnerHTML={{ __html: adsInitScript }} />`.
 */
export const adsInitScript = `document.documentElement.setAttribute(${JSON.stringify(ADS_ROOT_ATTRIBUTE)},'off')`;
