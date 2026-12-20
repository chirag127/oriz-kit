# @chirag127/oriz-shell

Astro shell extracted from oriz-pdf: `BaseLayout`, `ToolLayout`, `Header`, `Footer`, `Sidebar`, `Breadcrumbs`
(`.astro` source) and shadcn/ui components (built JS). Footer links go to root `/legal/` pages.
Pair with `@chirag127/oriz-design/globals.css` and add `@source` for this package.

## AdSlot (FR-87)

`AdSlot.astro` renders nothing unless the build has `PUBLIC_ADS_ENABLED=true` and `PUBLIC_ADSENSE_CLIENT=ca-pub-...`.
When rendered, the slot stays hidden and no AdSense script loads unless a stored choice
(`oriz_consent_v1`) has `adsOptOut: false`. The kit has no banner that writes this choice, so ads stay off; Data Saver also keeps ads off. Place it in the `after-main` slot or
below content, never inside a tool area (`data-oriz-tool`, forms, dialogs): such slots are skipped at run time.
`ads.txt.template` holds the `ads.txt` line; copy it to `site/public/ads.txt` only after AdSense approval. Ads stay off by default.

## Analytics (FR-85)

`BaseLayout` renders `Analytics`. It loads only the Cloudflare Web Analytics beacon, set by `PUBLIC_CF_BEACON`. The beacon is anonymous and sets no cookies, so it loads on every page with no consent step. Empty means nothing loads. There is no consent or cookie banner, no GA4 and no PostHog (owner decision 2026-12-20).
