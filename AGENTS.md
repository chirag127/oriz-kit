# oriz-kit agent instructions

pnpm workspace (`chirag127/oriz-kit`, public, AGPL-3.0-or-later) with shared npm packages under the `@chirag127` scope
for Next.js 16 App Router sites built as static exports. Read `okf/index.md` first.
It is the `kit/` submodule of the top umbrella `chirag127/oriz-root` (`apps/` = oriz-apps, `guides/` = oriz-guides).
Consumers copy tarballs from `.tarballs/` into their own `vendor/`; no build reads this folder.

## Layout

- `packages/seo`: Next.js `Metadata`, JSON-LD, sitemap, robots and `llms.txt` helpers.
- Analytics: only the cookieless Cloudflare Web Analytics beacon (`oriz-shell` `Analytics.astro`). No consent or cookie banner, no GA4 (owner, 2026-12-20).
- `packages/ads`: AdSense slot, lazy-loaded, behind a global off switch.
- `packages/layout`: shadcn/ui Sidebar site shell (built JS, Tailwind v4 `@source`).
- `packages/auth`, `packages/sync`: Firebase Auth email links, Firestore sync, Google Drive backup.
- `packages/telegram`: send-only Telegram alerts with the user's own bot token.
- `packages/errors`: tiny Sentry error reporter (no SDK); apps start it only after consent.
- `subs/oriz-kit-packages-ai`: `@chirag127/oz-ai`, a Git submodule of `chirag127/oz-ai` (own lint and build setup).
- `examples/next-demo`: private demo app. Static output goes to `examples/next-demo/out`.
- `scripts/`: `check-demo.ts`, `check-budget.ts`, `clean.ts`, hook helpers. Tests sit next to them.
- `.changeset/`, `.github/workflows/release.yml`: Changesets and npm trusted publishing.
- `renovate.json`: extends `github>chirag127/renovate-config`.

## Commands

| Job        | Command             | Healthy output (tail)                                            |
| ---------- | ------------------- | ---------------------------------------------------------------- |
| Install    | `pnpm install`      | `Done in ... using pnpm v12.28.0`                                |
| Lint       | `pnpm lint`         | `Checked N files in ...ms. No fixes applied.`                    |
| Build      | `pnpm build`        | exit 0, `examples/next-demo/out/index.html` exists               |
| Typecheck  | `pnpm typecheck`    | no errors, exit 0                                                |
| Unit tests | `pnpm test`         | `Test Files  N passed (N)` for each package and the root scripts |
| Demo check | `pnpm check:demo`   | `demo check OK: ...; JS max N KB of 220 KB`                      |
| JS budget  | `pnpm check:budget <outDir> [--budget-kb=220] [--base=/]` | `budget OK: N pages; JS max N KB of 220 KB` |
| End to end | `pnpm test:e2e`     | `N passed`                                                       |
| Full check | `pnpm check`        | `demo check OK: ...`                                             |

Git hooks (`lefthook.yml`, installed by `pnpm install`): pre-commit runs betterleaks on the staged diff and
`biome check --staged`; pre-push runs `pnpm lint`.

## Rules

- Strict TypeScript (`tsconfig.base.json`). ESM only. Relative imports in `src/` use `.js` extensions.
- Packages ship built JS and `.d.ts` in `dist/`, never raw TSX. Keep `"use client"` on client components.
- React, react-dom and next are peer dependencies. Pin exact versions for every dependency you add.
- Keep packages small. No runtime network calls in tests; mock `fetch`, Firebase and `window`.
- Trackers and ads never load before consent. The static HTML must not contain their script tags.
- Ads stay off unless the site flag is on, a client and slot are set, and the visitor has not opted out.
- JavaScript budget: 220 KB gzip per page for sites, 300 KB for docs sites. CI fails above it.
- Never publish to npm from an agent session. Publishing runs in GitHub Actions once the owner sets
  `NPM_TRUSTED_PUBLISHING=true`.
- Never deprecate: delete or modify in place. Never keep a `log.md`; Git holds history.
- Format and lint with Biome (`biome.json`). Do not reformat `subs/oriz-kit-packages-ai`; it is a submodule.
