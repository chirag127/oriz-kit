// A tiny script for <head>, next to the theme init script. Before the first paint it marks <html> with
// data-consent="unset" when no valid choice is stored and Global Privacy Control is off. The consent bar's CSS
// shows the bar only under that mark, so the static HTML never shifts after hydration.
import { CONSENT_MAX_AGE_DAYS, CONSENT_STORAGE_KEY, CONSENT_VERSION } from './choice.js';

/** The attribute on <html> that the head script sets. */
export const CONSENT_UNSET_ATTRIBUTE = 'data-consent';

/** Inline this in <head> (for example in the same <script> as `themeInitScript`). */
export const consentInitScript = `(()=>{try{if(navigator.globalPrivacyControl===true)return;let c=null;try{c=JSON.parse(localStorage.getItem(${JSON.stringify(CONSENT_STORAGE_KEY)})||'null')}catch{}const t=c&&c.version===${CONSENT_VERSION}&&typeof c.updatedAt==='string'?Date.parse(c.updatedAt):NaN;if(t===t&&Date.now()-t<=${CONSENT_MAX_AGE_DAYS * 24 * 60 * 60 * 1000})return;document.documentElement.setAttribute('${CONSENT_UNSET_ATTRIBUTE}','unset')}catch{}})()`;

/**
 * The bar is hidden by default. It shows when the head script marked the page (before hydration), or when it is
 * open after hydration (`data-open`). `hidden` always wins.
 */
export const consentBarCss =
  '[data-oriz-consent]{display:none}:root[data-consent=unset] [data-oriz-consent]:not([hidden]),[data-oriz-consent][data-open]:not([hidden]){display:block}';
