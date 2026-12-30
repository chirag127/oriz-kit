---
type: Policy
title: oriz-kit decisions
description: "Owner decisions from grill rounds 18 and 19 (2026-12-10) that shape the kit."
tags: [decisions, nextjs, npm, renovate, analytics, ads]
generated: { by: "omp/sap-aic/gpt-6-astra", at: "2026-12-29T01:07:20Z" }
status: draft
x-legacy-updated: 2026-12-10
x-legacy-verified-date: "2026-12-10"
sources:
  - id: current
    resource: "local oriz-kit package.json, pnpm-workspace.yaml, subs/oriz-*/package.json and LICENSE"
    title: Current workspace and license boundary
  - id: release
    resource: "local oriz-kit .github/workflows/release.yml"
    title: Current manual release gates
  - id: scope
    resource: "user-authorized extraction documentation scope, 2026-12-29"
    title: Local unreleased scope and compatibility boundary
  - id: trusted
    resource: https://docs.npmjs.com/trusted-publishers
    title: npm trusted publishing
  - id: presets
    resource: https://docs.renovatebot.com/config-presets/
    title: Renovate shareable config presets
  - id: tailwind
    resource: https://tailwindcss.com/docs/detecting-classes-in-source-files
    title: Tailwind CSS detecting classes in source files
---

# oriz-kit decisions

The round-18/19 decisions below are retained as historical context, not a new owner attestation. Current manifests and workflow supersede their Next-only and automatic-release assumptions; this note is unverified and needs owner review.

## Current extraction boundary

- The active inventory is 21 `@chirag127/oriz-*` packages under `subs/oriz-*`, with optional framework-free, React and Astro entries alongside Next-oriented helpers. `site/` is Astro documentation; the Next demo is a consumer, not the universal stack.[^current]
- Original code is MIT with required notices; third-party terms remain intact.[^current]
- The extraction is an unreleased local artifact. Caller migration and ownership of legacy `packages/` and `subs/oriz-kit-packages-ai` remain unresolved. No Git registration, clean-clone readiness, publication or fleet rollout is claimed.[^scope]
- Preserve CLI/storage protocol names such as `oz-ai` and `oz-ai:settings`; package naming changes do not authorize changing these compatibility contracts.[^scope]
- Pushes select release mode and may check/pack artifacts. Version PRs need manual dispatch on `main`, `approve_version=true` and version mode. Publication needs manual dispatch on `main`, `approve_publish=true`, the trusted-publishing variable and successful pack job. Neither gate establishes that a release occurred.[^release]

## Historical sharing decisions (round 18 research, round 19 f3)

- The kit ships as npm packages from this pnpm workspace, versioned with Changesets.
- Publishing uses npm trusted publishing from GitHub Actions, with no token[^trusted].
  The trusted publisher is `chirag127/oriz-kit` (the repo was renamed from `web-kit`).
- Renovate rolls updates out to the app repos through one shared preset,
  `github>chirag127/renovate-config`[^presets]. `@chirag127/*` updates form one grouped pull request
  with no release-age wait, and minor and patch updates automerge on green CI.
- Packages ship built JS and `.d.ts`, so apps need no `transpilePackages`. Apps add a Tailwind v4
  `@source` line for each package's `dist` folder[^tailwind].
- Rejected: pnpm git dependencies (Renovate skips `path:` dependencies), a shadcn registry for synced
  code (no update command), and one monorepo for all apps (conflicts with one repo per category).
- shadcn primitives stay copied into each app. Composed parts that must match everywhere ship here.

## Historical stack and features (round 19)

These record the earlier site direction, not mandatory dependencies or current policy for every reusable package. In particular, current manifests include optional consent and consent-gated analytics packages.[^current]

- f1: Public sites use Next.js 16 static export. The CI JavaScript budget is 220 KB per page.
- f4: Sign-in and sync use Firebase Auth, email links sent by a Worker through Resend, Firestore on the
  Spark plan, and a visible Google Drive backup (`drive.file` scope).
- f5: AI code is a small own MIT adapter: a browser client plus a pass-through SSE Worker.
  The existing `@chirag127/oz-ai` package (`subs/oriz-kit-packages-ai`, submodule) is used for it.
- f8: Own repos run lefthook with a betterleaks secret scan before each commit.
- p7: Only Cloudflare Web Analytics, which sets no cookies, on every page. No GA4, Clarity, PostHog
  or consent banner (owner decision 2026-12-20, replaces keep-all-four).
- p8: AdSense Auto ads load in a lazy slot behind one global off switch.
- p13: Telegram alerts use the user's own bot token, stored encrypted, send-only.

## Documentation rule (round 19 o4)

- Never deprecate a note or API: delete it or modify it in place. Never keep a `log.md`.

[^current]: Local workspace membership, active manifests and LICENSE.
[^release]: Local release.yml manual job conditions.
[^scope]: User-authorized extraction boundary and compatibility requirements.
[^trusted]: <https://docs.npmjs.com/trusted-publishers>
[^presets]: <https://docs.renovatebot.com/config-presets/>
[^tailwind]: <https://tailwindcss.com/docs/detecting-classes-in-source-files>
