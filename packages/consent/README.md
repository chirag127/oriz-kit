# @chirag127/consent

A small consent banner and a gate for analytics scripts.

- Cloudflare Web Analytics: cookieless, always on when a token is set.
- Google Analytics 4: Consent Mode v2 defaults are all denied; `gtag.js` loads only after the visitor allows analytics.
- Microsoft Clarity: loads only after the visitor allows behaviour tracking, then gets `consentv2`. Withdrawing consent calls `clarity('consent', false)` and clears its cookies.
- Global Privacy Control counts as "reject".
- PostHog is not loaded here. It runs on app pages only; start it yourself with `onConsentChange()`.

Ported from the oriz-in site. The storage key (`oriz_consent_v1`) and event (`oriz:consent`) are unchanged, so existing choices stay valid.

## Install

```bash
pnpm add @chirag127/consent
```

## Astro usage

```astro
---
import AnalyticsHead from '@chirag127/consent/AnalyticsHead.astro';
import ConsentBanner from '@chirag127/consent/ConsentBanner.astro';

const gaId = import.meta.env.PUBLIC_GA_ID;
const clarityId = import.meta.env.PUBLIC_CLARITY_ID;
---

<html lang="en">
  <head>
    <AnalyticsHead cfBeaconToken={import.meta.env.PUBLIC_CF_BEACON_TOKEN} gaId={gaId} />
  </head>
  <body>
    <slot />
    <footer><button type="button" data-consent-open>Privacy choices</button></footer>
    <ConsentBanner gaId={gaId} clarityId={clarityId} ads privacyHref="/legal/privacy/" />
  </body>
</html>
```

The banner uses Tailwind v4 utilities with the default shadcn/ui tokens. Tell Tailwind to scan the package:

```css
@source "../node_modules/@chirag127/consent/components";
```

## Plain TypeScript

```ts
import { initConsentBanner, onConsentChange } from '@chirag127/consent';

const root = document.querySelector<HTMLElement>('[data-consent-banner]');
if (root) initConsentBanner({ root, config: { gaId: 'G-XXXXXXX', clarityId: 'abcd1234' } });

// App pages only: start PostHog after consent.
onConsentChange((choice) => {
  if (choice.surveys || choice.analytics) void import('posthog-js').then(({ default: ph }) => ph.init('phc_...'));
});
```

Markup hooks: `[data-consent-accept]`, `[data-consent-reject]`, `[data-consent-save]`, `input[data-consent-choice="analytics|behaviour|surveys|adsOptOut"]`, `[data-consent-status]`, and `[data-consent-open]` anywhere on the page.
