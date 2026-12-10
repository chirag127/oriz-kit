# oriz-kit agent instructions

Minimal pnpm workspace monorepo (`chirag127/oriz-kit`) holding shared TypeScript and Astro packages
under the `@chirag127` scope (`@chirag127/seo`, `@chirag127/consent`, `@chirag127/ads`).

## Commands

| Job        | Command           | Healthy output (tail)                                                                               |
| ---------- | ----------------- | --------------------------------------------------------------------------------------------------- |
| Install    | `pnpm install`    | `Done in ... using pnpm v12.28.0`                                                                   |
| Lint       | `pnpm lint`       | `Checked N files in ...ms. No fixes applied.`                                                       |
| Build      | `pnpm build`      | `[build] Complete!`                                                                                 |
| Typecheck  | `pnpm typecheck`  | no output, exit 0                                                                                   |
| Unit tests | `pnpm test`       | `Test Files  N passed (N)`                                                                          |
| Demo check | `pnpm check:demo` | `demo check OK: SEO, consent gate, ads gate, llms.txt, robots.txt, sitemap; JS ... bytes of 102400` |
| Full check | `pnpm check`      | `demo check OK: ...`                                                                                |

## Layout

- `packages/seo/`: `@chirag127/seo` — meta, canonical, JSON-LD, sitemap filter, `robots.txt`, `llms.txt`, `components/Seo.astro`.
- `packages/consent/`: `@chirag127/consent` — consent storage/choice, GA4 + Clarity consent gate, `components/AnalyticsHead.astro`, `components/ConsentBanner.astro`.
- `packages/ads/`: `@chirag127/ads` — ad flags, lazy `IntersectionObserver` loader, `components/AdSlot.astro`.
- `examples/demo/`: private Astro 7 demo site consuming all three packages via `workspace:*`, checked by `scripts/check-demo.ts`.
- `.changeset/` and `.github/workflows/release.yml`: Changesets v3 + `changesets/action` v2 split jobs (`select-mode` -> `version` / `pack` -> `publish`) for npm trusted publishing.

## Rules

- Strict TypeScript (`tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `verbatimModuleSyntax`, `erasableSyntaxOnly`).
- ESM everywhere (`"type": "module"`, `.js` extensions on relative imports in `src/`).
- Keep packages tiny and zero-runtime-dependency. Do not pull `posthog-js` into `@chirag127/consent` (PostHog loads on app pages only via `onConsentChange()`).
- Ads stay off unless the site flag is `"true"` or `"1"`, a client and slot are set, the visitor has not opted out, and the connection is not Data Saver/2G.
- Never publish to npm from an agent session. Publishing runs in GitHub Actions once `NPM_TRUSTED_PUBLISHING=true` is set by the owner.
- Formatting and linting use Biome (`biome.json`).
