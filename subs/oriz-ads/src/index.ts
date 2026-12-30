export {
  type AdConsentSnapshot,
  type AdConsentSource,
  type AdRouteClass,
  ADS_OFF_EVENT,
  isAdsSwitchedOff,
  switchAdsOff,
  type AdGateInput,
  type AdGateReason,
  adGate,
  type ConnectionLike,
  isSlowConnection,
  isTruthyFlag,
  shouldShowAds,
} from './flags.js';
export {
  ADSENSE_SCRIPT_ID,
  adsenseScriptUrl,
  type LazyAdSlotHandle,
  type LazyAdSlotOptions,
  lazyLoadAdSlot,
  loadAdsenseScript,
  releaseAdsenseScript,
} from './loader.js';
export { AdSlot, type AdSlotProps } from './react/AdSlot.js';
export { type AdsContextValue, AdsProvider, type AdsProviderProps, useAds } from './react/AdsProvider.js';
export { AdsToggle, type AdsToggleProps } from './react/AdsToggle.js';
export { type IdleOptions, onIdleOrInteraction } from './schedule.js';
export {
  ADS_HIDE_CSS,
  ADS_OFF_STORAGE_KEY,
  ADS_PREFERENCE_EVENT,
  ADS_ROOT_ATTRIBUTE,
  adsInitScript,
  readAdsOff,
  readConnection,
  setAdsOff,
  subscribeAdsState,
} from './state.js';
