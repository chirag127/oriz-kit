---
type: Reference
title: oriz-kit commands
description: "Repo commands, what each one checks and what healthy output looks like."
tags: [commands, ci, checks]
generated: { by: "omp/sap-aic/gpt-6-astra", at: "2026-12-29T01:07:20Z" }
status: draft
sources:
  - id: scripts
    resource: "local oriz-kit package.json and site/package.json scripts"
    title: Root and documentation commands
  - id: release
    resource: "local oriz-kit .github/workflows/release.yml"
    title: Release job conditions
x-legacy-updated: 2026-12-10
x-legacy-verified-date: "2026-12-10"
---

# oriz-kit commands

Run root commands from the repo root. The table describes configured commands and expected success signals, not observed execution receipts. The extraction remains unreleased; no command listed here establishes consumer migration or publication.[^scripts]

| Command | What it does | Healthy output (tail) |
| --- | --- | --- |
| `pnpm install` | Installs dependencies and the lefthook Git hooks (skipped in CI) | `Done in ... using pnpm v12.28.0` |
| `pnpm lint` | `biome check .` | `Checked N files in ...ms. No fixes applied.` |
| `pnpm format` | `biome check --write .` | `Fixed N files` or no changes |
| `pnpm build` | Builds active `./subs/oriz-*` packages, Next demo and Astro docs | exit 0; consumer outputs are local artifacts |
| `pnpm typecheck` | Checks active packages, demo, Astro docs and root TypeScript | no errors, exit 0 |
| `pnpm test` | Runs available active-package tests, then root Vitest | passing test summaries, exit 0 |
| `pnpm check:demo` | Checks the demo export (SEO, gates, files, budget) | `demo check OK: ...; JS max N KB of 220 KB` |
| `pnpm check:budget <outDir> [--budget-kb=220] [--base=/]` | Per-page gzip JS budget for any export | `budget OK: N pages; JS max N KB of 220 KB` |
| `pnpm test:e2e` | Playwright tests of the demo | `N passed` |
| `pnpm check` | lint, build, typecheck, test, demo check | `demo check OK: ...` |
| `pnpm changeset` | Records a package change for the next release | writes `.changeset/<name>.md` |

## Documentation and release boundaries

In `site/`, `pnpm build`, `pnpm typecheck`, `pnpm lint` and `pnpm test` invoke Astro build/check, Biome and Node tests respectively. These are optional documentation-consumer checks, not a Next-only package requirement.[^scripts]

`pnpm version-packages` invokes Changesets versioning; `pnpm release` invokes actual publishing, not a dry run. Neither should be run without explicit authorization. Workflow version PRs require manual dispatch on `main`, `approve_version=true` and version mode. Publication additionally requires its separate `approve_publish=true` gate, the trusted-publishing variable and successful pack job.[^scripts][^release]

CLI/storage names such as `oz-ai` and `oz-ai:settings` are deliberate compatibility contracts, not stale package names to replace mechanically. See [decisions](decisions.md).

[^scripts]: Local root and site package.json scripts; expected outputs are descriptive, not verified receipts.
[^release]: Local .github/workflows/release.yml conditions.

## Git hooks

- `pre-commit`: `node scripts/scan-staged-secrets.ts` runs `betterleaks git --pre-commit --staged`
  (from `%LOCALAPPDATA%/sec-tools/betterleaks/` or `PATH`; skipped with a message if missing),
  and `biome check --staged`.
- `pre-push`: `pnpm lint`.
- Reinstall the hooks with `pnpm exec lefthook install`.
