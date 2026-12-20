---
'@chirag127/oriz-shell': minor
---

Add GA4 to `Analytics.astro`, set by `PUBLIC_GA_ID`, with Consent Mode v2 in basic mode. Every page sets the four consent signals to denied (`wait_for_update: 500`). gtag.js loads and page views are sent only after Accept in the kit `ConsentBanner`; then `analytics_storage` is granted and the ad signals stay denied. Reject or no choice sends nothing to Google. `consentBannerNeeded` takes an optional GA4 ID, so the banner also shows when only GA4 is configured.
