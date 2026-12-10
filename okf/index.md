---
okf_version: "0.3"
title: oriz-kit knowledge index
description: Shared npm packages for oriz.in sites (repo chirag127/oriz-kit, renamed from web-kit on 2026-12-10).
license: MIT
---

# oriz-kit knowledge

- Monorepo: `chirag127/oriz-kit` (renamed from `web-kit`, decision f3 2026-12-10), pnpm workspaces (`pnpm@12.28.0`), Changesets (`@changesets/cli@3.1.0`),
  Biome (`@biomejs/biome@2.6.10`), TypeScript 6.0.3, Vitest 5.1.2.
- Packages shipped in phase 1 (decision r17, 2026-12-10):
  - `@chirag127/seo` — ported from `oriz-in` `src/components/Seo.astro`, `src/pages/llms.txt.ts` and
    `astro.config.mjs` sitemap filter.
  - `@chirag127/consent` — ported from `oriz-in` `src/lib/consent.ts`, `src/components/AnalyticsHead.astro`
    and `src/components/ConsentBanner.astro`. Keeps storage key `oriz_consent_v1` and event `oriz:consent`.
    PostHog is excluded (app pages only via `onConsentChange`).
  - `@chirag127/ads` — ported from `oriz-in` `src/components/AdSlot.astro`, `src/components/AdsLoader.astro`
    and `src/lib/site.ts` (`isTruthyFlag`). Lazy-loaded with `IntersectionObserver`, off by default, off on
    Data Saver / 2G.
- Release workflow (`.github/workflows/release.yml`): uses `changesets/action` v2 split sub-actions
  (`select-mode`, `version`, `pack`, `publish`) with `id-token: write` only on `publish` for npm trusted
  publishing (OIDC). Sources: <https://changesets.dev/guide/automating> and
  <https://docs.npmjs.com/trusted-publishers> (verified 2026-12-10).
- Publish gate: `publish` job requires repository variable `NPM_TRUSTED_PUBLISHING=true` so pushes to `main`
  verify builds and tarballs without failing before the owner finishes one-time npm trusted publisher setup.
- Commands and rules: see `../AGENTS.md`.
