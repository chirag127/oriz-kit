---
'@chirag127/oriz-core': minor
'@chirag127/oriz-react': minor
'@chirag127/oriz-astro': minor
---

Shell gaps found while moving the Oriz sites onto the kit (December 2026). All changes are backward compatible.

- Current page under a URL prefix: Header, Sidebar and PageFrame mark the current page from `Astro.url.pathname` under the Astro `base` or `ORIZ_PATH_PREFIX` (the BaseLayout canonical rule). An explicit `currentPath` still wins. New `pathPrefix` prop on the Astro and React parts. New helpers `withPathPrefix`, `normalizePathPrefix`, `sitePathPrefix`, `shellCurrentPath`, `envPathPrefix`.
- Footer: a site column titled "More" (or "Legal") merges into the kit column, and links whose href is already in the footer are dropped, so footer landmark labels stay unique. New `legalBase` prop for sites on another domain.
- ToolPage: "Related tools" uses the kit `CardGrid`/`LinkCard` and accepts `LinkCardItem[]` as well as the old `{ name, tagline, href }[]`. "How to" step cards get the shadcn card look (`rounded-xl border bg-card`).
- LinkCard and OrizLinkCard: new `external` prop; absolute http(s) URLs to a host other than oriz.in are detected. External cards open in a new tab with `rel="noopener noreferrer"`, an icon and "(opens in a new tab)". New helper `isExternalHref`.
- React: new `OrizBreadcrumbs` (same HTML as `Breadcrumbs.astro`). New `linkComponent` prop (for example next/link) for root-relative links in the React parts; plain `<a>` stays the default.
- Phone menu: the default "Home" item is left out when another menu item has the same label. Sidebar groups marked `collapsible` are `<details>` groups in the phone menu too.
- Sidebar items take optional child `items`, shown one level deeper while the parent or a child is current (sidebar and phone menu).
- BaseLayout and PageFrame: new `twitterCard` prop (`'summary'` default, or `'summary_large_image'`).
- package.json: `astro` is an optional peer; the `lucide-react` peer range is `^1.89.0`.
