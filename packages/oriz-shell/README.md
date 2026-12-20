# @chirag127/oriz-shell

Astro shell extracted from oriz-pdf: `BaseLayout`, `ToolLayout`, `Header`, `Footer`, `Sidebar`, `Breadcrumbs`
(`.astro` source) and shadcn/ui components (built JS). Footer links go to root `/legal/` pages.
Pair with `@chirag127/oriz-design/globals.css` and add `@source` for this package.

## AdSlot (FR-87)

`AdSlot.astro` renders nothing unless the build has `PUBLIC_ADS_ENABLED=true` and `PUBLIC_ADSENSE_CLIENT=ca-pub-...`.
When rendered, the slot stays hidden and no AdSense script loads until the visitor has a stored consent choice
(`oriz_consent_v1`) with `adsOptOut: false`; Data Saver also keeps ads off. Place it in the `after-main` slot or
below content, never inside a tool area (`data-oriz-tool`, forms, dialogs): such slots are skipped at run time.
`ads.txt.template` holds the `ads.txt` line; copy it to `site/public/ads.txt` only after AdSense approval. Ads stay off by default.

## Analytics and consent (FR-85, FR-86)

`BaseLayout` renders `ConsentBanner` and `Analytics`. Both stay off until you set build variables. No keys are stored in the repo.

- `PUBLIC_CF_BEACON`: Cloudflare Web Analytics token. When set, the anonymous, cookieless beacon loads on every page with no banner.
- `PUBLIC_POSTHOG_KEY` (`phc_...`, optional `PUBLIC_POSTHOG_HOST`): PostHog loads only after the visitor accepts. Reject or no choice means it never loads.
- `PUBLIC_GA_ID` (`G-...`): GA4 with Consent Mode v2, basic mode. On every page the gtag stub sets `ad_storage`, `ad_user_data`, `ad_personalization` and `analytics_storage` to `denied` (`wait_for_update: 500`). gtag.js loads, and page views are sent, only after the visitor clicks Accept; then `analytics_storage` becomes `granted` and the ad signals stay `denied`. Reject or no choice means no request goes to Google. A later Reject denies `analytics_storage` again and sets `ga-disable-<ID>`.
- `ConsentBanner` shows only when PostHog, GA4 or ads are configured. Accept or Reject is saved in localStorage as `oriz_consent_v1` (same shape as `@chirag127/consent`, also read by `AdSlot`) and fires the `oriz:consent` event. Dispatch `oriz:consent-open` to show it again.
