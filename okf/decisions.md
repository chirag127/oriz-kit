---
type: Policy
title: oriz-kit decisions
description: "Owner decisions from grill rounds 18 and 19 (2026-12-10) that shape the kit."
tags: [decisions, nextjs, npm, renovate, analytics, ads]
generated: { by: "omp/gemini-4-carbon", at: "2026-12-22T20:00:00Z" }
x-legacy-updated: 2026-12-10
x-legacy-verified-date: "2026-12-10"
sources:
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

All decided by the owner on 2026-12-10.

## How the kit is shared (round 18 research, round 19 f3)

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

## Stack and features (round 19)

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

[^trusted]: <https://docs.npmjs.com/trusted-publishers>
[^presets]: <https://docs.renovatebot.com/config-presets/>
[^tailwind]: <https://tailwindcss.com/docs/detecting-classes-in-source-files>
