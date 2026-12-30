---
type: Architecture
title: oriz-kit architecture
description: "How the oriz-kit packages, the demo app, the checks and the release flow fit together."
tags: [architecture, astro, react, pnpm, changesets]
generated: { by: "omp/sap-aic/gpt-6-astra", at: "2026-12-29T01:07:20Z" }
status: draft
sources:
  - id: workspace
    resource: "local oriz-kit package.json and pnpm-workspace.yaml"
    title: Workspace membership and scripts
  - id: manifests
    resource: "local oriz-kit subs/oriz-*/package.json and site/package.json"
    title: Active package exports and documentation app
  - id: release
    resource: "local oriz-kit .github/workflows/release.yml"
    title: Manual release gates
  - id: boundary
    resource: "user-authorized local extraction documentation scope, 2026-12-29"
    title: Unreleased extraction and unresolved ownership boundary
  - id: license
    resource: "local oriz-kit LICENSE and subs/oriz-*/package.json"
    title: Original-code licensing
x-legacy-updated: 2026-12-11
x-legacy-verified-date: "2026-12-10"
---

# oriz-kit architecture

## Workspace

- pnpm 12.28.0 workspace: `subs/oriz-*`, explicitly excluding `subs/oriz-kit-packages-ai`, plus `examples/*` and `site`. The exclusion keeps the legacy `@chirag127/oz-ai` checkout outside workspace release membership without deleting its history or migrating its consumers. Node 22.14.0 or later; root tools include TypeScript 6.0.3, Vitest 5.1.2, Biome 2.6.10 and lefthook 2.3.2.[^workspace]
- Framework-free logic, React and Astro are selectable entries; Next-specific packages and the Next demo do not impose Next on all consumers. `site/` is the Astro documentation app.[^manifests]
- This is an unreleased local artifact. Caller migration and legacy `packages/` / `subs/oriz-kit-packages-ai` ownership remain unresolved. Builds do not prove Git registration, clean-clone reproducibility, publication or fleet rollout.[^boundary]

## Packages

The 21 active manifests use names `@chirag127/oriz-*` in corresponding `subs/oriz-*` folders:[^manifests]

| Packages (suffix after `oriz-`) | Role |
| --- | --- |
| `theme`, `core`, `browser` | CSS, pure models/classes, DOM behavior |
| `ui`, `search`, `react`, `astro` | Primitives, search and optional renderers |
| `brand`, `chrome` | Optional Oriz identity and Astro chrome |
| `seo`, `layout`, `ads` | Next-oriented integrations |
| `auth`, `sync`, `telegram`, `errors` | Optional services |
| `ai`, `ai-settings` | Multi-runtime AI and React settings |
| `file`, `consent`, `analytics` | Browser helpers and consent-aware integrations |

Manifest exports, rather than a universal `dist/` rule, define consumption: Astro components and CSS can be source assets; JS entries generally point at built JS and types. Peer requirements vary by package. Original code is MIT; preserve copyright/permission notices and third-party terms.[^manifests][^license]

## Demo and checks

- `examples/next-demo` is a private Next.js app that uses the packages through `workspace:*`.
  `pnpm build` writes its static export to `examples/next-demo/out`.
- `scripts/check-budget.ts` walks every `.html` file in an export folder. Per page it sums the gzip
  (level 9) size of each `<script src>`, `<link rel=modulepreload>`, `<link rel=preload as=script>`
  and inline script, counting each file once. It fails when a page is over budget or a script file is missing.
- `scripts/check-demo.ts` checks the demo export: title, meta description, canonical and JSON-LD on the
  home page; `robots.txt`, `sitemap.xml` and `llms.txt`; the Cloudflare beacon; no GA, Clarity, PostHog or
  AdSense script tags; no consent or cookie banner markup; `data-oriz-ad-slot` markers; and the
  220 KB budget.
- CI (`.github/workflows/ci.yml`) checks out submodules, then runs install, lint, build, typecheck, unit
  tests, the demo check and the Playwright end-to-end tests (Chromium).

## Release

- Pushes to `main` select mode; publish mode runs checks and packing, not automatic publication.[^release]
- A version PR requires manual `workflow_dispatch` on `main`, `approve_version=true` and mode `version`.[^release]
- Publishing requires manual dispatch on `main`, `approve_publish=true`, `NPM_TRUSTED_PUBLISHING=true` and a successful pack job. Trusted-publisher setup names `chirag127/oriz-kit` and `release.yml`; publishing uses OIDC.[^release]
- No publication or downstream rollout is established by this note. The [commands](commands.md) describe configured behavior, not execution receipts.[^boundary]

[^workspace]: Local root package.json and pnpm-workspace.yaml.
[^manifests]: Local active package manifests and site/package.json.
[^release]: Local .github/workflows/release.yml job conditions.
[^boundary]: User-authorized extraction scope and unresolved ownership boundary.
[^license]: Local LICENSE and active manifest license fields; retain third-party notices.
