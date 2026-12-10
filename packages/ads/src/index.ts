export {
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
} from './loader.js';
