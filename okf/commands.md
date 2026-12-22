---
type: Reference
title: oriz-kit commands
description: "Repo commands, what each one checks and what healthy output looks like."
tags: [commands, ci, checks]
generated: { by: "omp/gemini-4-carbon", at: "2026-12-22T20:00:00Z" }
x-legacy-updated: 2026-12-10
x-legacy-verified-date: "2026-12-10"
---

# oriz-kit commands

Run them from the repo root.

| Command | What it does | Healthy output (tail) |
| --- | --- | --- |
| `pnpm install` | Installs dependencies and the lefthook Git hooks (skipped in CI) | `Done in ... using pnpm v12.28.0` |
| `pnpm lint` | `biome check .` | `Checked N files in ...ms. No fixes applied.` |
| `pnpm format` | `biome check --write .` | `Fixed N files` or no changes |
| `pnpm build` | Builds every package, then the demo static export | exit 0, `examples/next-demo/out/index.html` exists |
| `pnpm typecheck` | `tsc` for each package, the demo and `scripts/` | no errors, exit 0 |
| `pnpm test` | Vitest in each package, then the root script tests | `Test Files  N passed (N)` |
| `pnpm check:demo` | Checks the demo export (SEO, gates, files, budget) | `demo check OK: ...; JS max N KB of 220 KB` |
| `pnpm check:budget <outDir> [--budget-kb=220] [--base=/]` | Per-page gzip JS budget for any export | `budget OK: N pages; JS max N KB of 220 KB` |
| `pnpm test:e2e` | Playwright tests of the demo | `N passed` |
| `pnpm check` | lint, build, typecheck, test, demo check | `demo check OK: ...` |
| `pnpm changeset` | Records a package change for the next release | writes `.changeset/<name>.md` |

## Git hooks

- `pre-commit`: `node scripts/scan-staged-secrets.ts` runs `betterleaks git --pre-commit --staged`
  (from `%LOCALAPPDATA%/sec-tools/betterleaks/` or `PATH`; skipped with a message if missing),
  and `biome check --staged`.
- `pre-push`: `pnpm lint`.
- Reinstall the hooks with `pnpm exec lefthook install`.
