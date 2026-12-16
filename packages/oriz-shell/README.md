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
