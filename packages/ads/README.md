# @chirag127/ads

A flag-gated, lazy-loaded ad slot. Ads are **off by default**.

An ad loads only when all of these hold:

1. The site flag is exactly `"true"` or `"1"` (for example `PUBLIC_ADS_ENABLED=true`).
2. A network client ID and ad unit are set.
3. The visitor has saved a consent choice (from `@chirag127/consent`) and did not tick "Do not show me ads".
4. The connection is not Data Saver or 2G.
5. The slot has scrolled near the viewport (`IntersectionObserver`, 200px margin).

The network script (`adsbygoogle.js`) is never requested at page load. Put slots below the main content,
never above a tool.

Today the loader supports Google AdSense in-page units. Other networks (Carbon, EthicalAds, Adsterra banner,
Monetag in-page) can be added behind their own flags later.

## Install

```bash
pnpm add @chirag127/ads
```

## Astro usage

```astro
---
import AdSlot from '@chirag127/ads/AdSlot.astro';
---

<main>...tool and help text...</main>
<AdSlot
  enabled={import.meta.env.PUBLIC_ADS_ENABLED}
  client={import.meta.env.PUBLIC_ADSENSE_CLIENT}
  unit={import.meta.env.PUBLIC_ADSENSE_SLOT_INPAGE}
/>
```

With the flag unset the component renders no HTML and no script.

## Plain TypeScript

```ts
import { lazyLoadAdSlot, shouldShowAds } from '@chirag127/ads';

const handle = lazyLoadAdSlot(document.getElementById('ad')!, {
  enabled: 'true',
  client: 'ca-pub-XXXXXXXX',
  slot: '1234567890',
  consent: { adsOptOut: false },
});
console.log(handle.reason); // 'ok' | 'disabled' | 'no-client' | 'no-choice' | 'opted-out' | 'slow-connection'
```
