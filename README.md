# oriz-kit

Shared npm packages for `oriz.in` sites built with Next.js 16 App Router as static exports.

This repository is the `kit/` submodule of the top umbrella `chirag127/oriz-root` (the oriz.in home site, with
`apps/` = oriz-apps and `guides/` = oriz-guides). Sites never read this folder at build time: each app and hub
copies the tarballs it needs from `.tarballs/` into its own `vendor/`.

## Packages

| Package | What it does |
| --- | --- |
| [`@chirag127/seo`](./packages/seo/README.md) | Next.js `Metadata`, JSON-LD, sitemap, `robots.txt` and `llms.txt` helpers. |
| [`@chirag127/consent`](./packages/consent/README.md) | Consent banner and gate. Cloudflare Web Analytics always; GA4, Clarity and PostHog only after consent. |
| [`@chirag127/ads`](./packages/ads/README.md) | Lazy-loaded AdSense slot with a global off switch. Off on Data Saver and 2G. |
| [`@chirag127/layout`](./packages/layout/README.md) | shadcn/ui Sidebar site shell with header, nav, breadcrumbs, footer and search. |
| `@chirag127/auth` | Firebase Auth sign-in with Google and email links. |
| [`@chirag127/sync`](./packages/sync/README.md) | Firestore sync with an offline cache and a Google Drive backup. |
| [`@chirag127/telegram`](./packages/telegram/README.md) | Send-only Telegram alerts with the user's own bot token. |
| [`@chirag127/errors`](./packages/errors/README.md) | Tiny Sentry error reporter: no SDK, sampled, no IP or personal data, started after consent. |
| [`@chirag127/oz-ai`](./subs/oriz-kit-packages-ai/README.md) | Browser AI client (Git submodule `chirag127/oz-ai`). |

Packages ship built JavaScript and type definitions. With Tailwind v4, add one line per package to your CSS:

```css
@source "../node_modules/@chirag127/layout/dist";
```

## Develop

```bash
git clone --recurse-submodules https://github.com/chirag127/oriz-kit.git
pnpm install
pnpm check
```

`pnpm check` runs lint, build, typecheck, unit tests and the demo check. The demo check builds on the
static export in `examples/next-demo/out` and fails if any page loads more than 220 KB of gzipped
JavaScript. Run `pnpm check:budget <outDir>` for the same budget check on any static export.

`pnpm install` also installs Git hooks: a betterleaks secret scan and Biome on commit, lint on push.

## Releases (Changesets + npm trusted publishing)

1. Run `pnpm changeset` and commit the generated Markdown file.
2. Merge to `main`. The `Release` workflow opens a "Version Packages" pull request.
3. Merging that pull request builds, verifies, packs and publishes to npm with GitHub OIDC trusted
   publishing (no long-lived `NPM_TOKEN`).
4. Renovate opens one grouped "oriz-kit packages" update in each app repository and automerges it on green CI.

### One-time publish setup

1. In GitHub repository settings under **Actions > General**, turn on **Allow GitHub Actions to create and approve pull requests**.
2. On npmjs.com, add a Trusted Publisher on each `@chirag127/*` package with repository `chirag127/oriz-kit` and workflow filename `release.yml`.
3. Add repository variable `NPM_TRUSTED_PUBLISHING=true` under **Settings > Secrets and variables > Actions > Variables**. Until it is set, `Release` still packs and checks tarballs on `main` and skips the npm upload.

## License

AGPL-3.0-or-later
