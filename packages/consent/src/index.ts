export { type ConsentBannerHandle, type ConsentBannerOptions, initConsentBanner } from './banner.js';
export {
  CONSENT_EVENT,
  CONSENT_MAX_AGE_DAYS,
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  type ConsentChoice,
  type ConsentFlags,
  createConsentChoice,
  getSafeStorage,
  hasGlobalPrivacyControl,
  isConsentExpired,
  onConsentChange,
  parseStoredConsent,
  readConsent,
  writeConsent,
} from './choice.js';
export {
  type AnalyticsConfig,
  applyConsent,
  CLARITY_SCRIPT_ID,
  clearCookiesByPrefix,
  GA4_SCRIPT_ID,
  loadScriptOnce,
} from './gate.js';
