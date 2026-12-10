// Page-wide consent store shared by the React components and any other script. The stored choice lives
// in localStorage under CONSENT_STORAGE_KEY; every save dispatches CONSENT_EVENT on `document`, and
// other tabs are picked up through the `storage` event. Framework-free and safe to import on the server.
import {
  CONSENT_EVENT,
  CONSENT_OPEN_EVENT,
  CONSENT_STORAGE_KEY,
  type ConsentChoice,
  type ConsentFlags,
  createConsentChoice,
  getSafeStorage,
  hasGlobalPrivacyControl,
  openConsentBanner,
  parseStoredConsent,
  writeConsent,
} from './choice.js';

// Used only when storage is blocked, so the choice still holds for this page view.
let memoryChoice: ConsentChoice | null = null;
let cachedRaw: string | null = null;
let cachedChoice: ConsentChoice | null = null;

/** Current choice, or null when none is stored. Returns the same object until the stored value changes. */
export function getConsentSnapshot(): ConsentChoice | null {
  const storage = getSafeStorage();
  if (!storage) {
    return memoryChoice;
  }
  let raw: string | null;
  try {
    raw = storage.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return memoryChoice;
  }
  if (raw === null) {
    return memoryChoice;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedChoice = parseStoredConsent(raw);
  }
  return cachedChoice;
}

/** Calls `onChange` after every saved choice in this tab or another tab. Returns an unsubscribe function. */
export function subscribeConsent(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined;
  }
  const onStorage = (event: StorageEvent): void => {
    if (event.key === null || event.key === CONSENT_STORAGE_KEY) {
      onChange();
    }
  };
  document.addEventListener(CONSENT_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    document.removeEventListener(CONSENT_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** Stores a choice and tells every listener. Returns the saved choice. */
export function saveConsent(flags: ConsentFlags): ConsentChoice {
  const choice = createConsentChoice(flags);
  memoryChoice = writeConsent(choice) ? null : choice;
  if (typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent<ConsentChoice>(CONSENT_EVENT, { detail: choice }));
  }
  return choice;
}

/** "Accept": analytics, behaviour and surveys allowed, ads shown. */
export function acceptConsent(): ConsentChoice {
  return saveConsent({ analytics: true, behaviour: true, surveys: true, adsOptOut: false });
}

/** "Reject": nothing optional loads and ads are opted out. */
export function rejectConsent(): ConsentChoice {
  return saveConsent({ adsOptOut: true });
}

/** Global Privacy Control counts as "reject" when the visitor has not chosen yet. Returns true if it applied. */
export function applyGlobalPrivacyControl(nav: Navigator | undefined = globalThis.navigator): boolean {
  if (getConsentSnapshot() !== null || !hasGlobalPrivacyControl(nav)) {
    return false;
  }
  rejectConsent();
  return true;
}

/** Reopens the consent banner, for a "Privacy choices" link. */
export function openConsentSettings(): void {
  openConsentBanner();
}

/** Calls `onOpen` each time openConsentSettings() runs. Returns an unsubscribe function. */
export function onConsentOpen(onOpen: () => void): () => void {
  if (typeof document === 'undefined') {
    return () => undefined;
  }
  document.addEventListener(CONSENT_OPEN_EVENT, onOpen);
  return () => document.removeEventListener(CONSENT_OPEN_EVENT, onOpen);
}
