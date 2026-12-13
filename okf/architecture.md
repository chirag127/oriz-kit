---
type: Architecture
title: oriz-kit architecture
description: How the oriz-kit packages, the demo app, the checks and the release flow fit together.
tags: [architecture, nextjs, pnpm, changesets]
generated:
  by: claude
  at: 2026-12-10
updated: 2026-12-11
verified: 2026-12-10
---

# oriz-kit architecture

## Workspace

- pnpm 12.28.0 workspace: `packages/*` and `examples/*`. Node 22.14.0 or later.
- TypeScript 6.0.3, Vitest 5.1.2, Biome 2.6.10, lefthook 2.3.2 in the root `devDependencies`.
- The kit moved from Astro to Next.js 16 App Router with `output: "export"` on 2026-12-10.

## Packages

| Package | Folder | Job |
| --- | --- | --- |
| `@chirag127/seo` | `packages/seo` | `Metadata`, JSON-LD, sitemap, robots, `llms.txt` |
| `@chirag127/consent` | `packages/consent` | Consent banner and analytics gate |
| `@chirag127/ads` | `packages/ads` | Lazy AdSense slot with a global off switch |
| `@chirag127/layout` | `packages/layout` | shadcn/ui Sidebar site shell |
| `@chirag127/auth` | `packages/auth` | Firebase Auth with email links sent by a Worker |
| `@chirag127/sync` | `packages/sync` | Firestore sync and Google Drive backup |
| `@chirag127/telegram` | `packages/telegram` | Send-only Telegram alerts |
| `@chirag127/errors` | `packages/errors` | Sentry error reporter (envelope endpoint, no SDK) |
| `@chirag127/oz-ai` | `subs/oriz-kit-packages-ai` (submodule `chirag127/oz-ai`) | Browser AI client |

- Each package builds with `tsc` into `dist/` (JS plus `.d.ts`). Apps need no `transpilePackages`.
- Apps add `@source "../node_modules/@chirag127/<pkg>/dist";` to their CSS so Tailwind v4 sees the classes.
- React, react-dom and next are peer dependencies.

## Demo and checks

- `examples/next-demo` is a private Next.js app that uses the packages through `workspace:*`.
  `pnpm build` writes its static export to `examples/next-demo/out`.
- `scripts/check-budget.ts` walks every `.html` file in an export folder. Per page it sums the gzip
  (level 9) size of each `<script src>`, `<link rel=modulepreload>`, `<link rel=preload as=script>`
  and inline script, counting each file once. It fails when a page is over budget or a script file is missing.
- `scripts/check-demo.ts` checks the demo export: title, meta description, canonical and JSON-LD on the
  home page; `robots.txt`, `sitemap.xml` and `llms.txt`; the Cloudflare beacon; no GA, Clarity, PostHog or
  AdSense script tags before consent; a `data-oriz-consent` element; `data-oriz-ad-slot` markers; and the
  220 KB budget.
- CI (`.github/workflows/ci.yml`) checks out submodules, then runs install, lint, build, typecheck, unit
  tests, the demo check and the Playwright end-to-end tests (Chromium).

## Release

- Changesets record changes. On `main`, `release.yml` opens a "Version Packages" pull request.
- Merging it packs the packages and publishes them with npm trusted publishing (OIDC, no token).
  The publish job runs only when the repository variable `NPM_TRUSTED_PUBLISHING` is `true`.
- The npm trusted publisher must name `chirag127/oriz-kit` and `release.yml`.
- Renovate (`renovate.json`, preset `github>chirag127/renovate-config`) rolls new versions out to the apps.
