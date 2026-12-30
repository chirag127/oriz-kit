# oriz-kit

Reusable packages for framework-free browser code, React and Astro, with optional Next.js-specific helpers.

This local workspace lives at `packages/subs/oriz-kit` in the public packages umbrella. The extraction is an unreleased local artifact: existing builds and tarballs do not establish publication, clean-clone reproducibility, Git registration or rollout to consumers. Caller migration and ownership of the legacy `packages/` tree and `subs/oriz-kit-packages-ai` remain unresolved.

## Packages

The 21 active package manifests live in `subs/oriz-*`; their npm names are `@chirag127/oriz-*`. Workspace membership explicitly excludes legacy `subs/oriz-kit-packages-ai`, so restoring that checkout does not enroll `@chirag127/oz-ai` as a release member. Its history and consumers are not migrated by this exclusion. Framework-free, React and Astro entries are selected per consumer, not installed as a mandatory Next-only stack. `@chirag127/oriz-brand` is an explicit, optional Oriz identity preset.

Import CSS from `@chirag127/oriz-theme/globals.css` and `@chirag127/oriz-theme/shell.css`. Import React renderers from `@chirag127/oriz-react`, Astro components from `@chirag127/oriz-astro/<Component>.astro`, and standalone primitives from `@chirag127/oriz-ui/<primitive>`. Renderers do not select an Oriz identity; Oriz sites opt in with `orizSite` and `orizFooter` from `@chirag127/oriz-brand`.

| Package | What it does |
| --- | --- |
| `oriz-theme`, `oriz-core`, `oriz-browser` | CSS tokens, pure models/classes and DOM behavior. |
| `oriz-ui`, `oriz-search`, `oriz-react`, `oriz-astro` | React primitives, search and optional renderers. |
| `oriz-brand`, `oriz-chrome` | Optional Oriz identity and Astro chrome. |
| `oriz-seo`, `oriz-layout`, `oriz-ads` | Next.js-oriented SEO, shell and ad integrations. |
| `oriz-auth`, `oriz-sync`, `oriz-telegram`, `oriz-errors` | Optional authentication, sync, alerts and error reporting. |
| `oriz-ai`, `oriz-ai-settings` | Runtime-specific AI clients and React settings. |
| `oriz-file`, `oriz-consent`, `oriz-analytics` | Browser file helpers, consent controls and consent-gated analytics. |

Manifest exports are authoritative: many packages expose built JavaScript and types, while Astro and CSS entries also expose source assets. With Tailwind v4, include the relevant package sources, for example:

```css
@source "../node_modules/@chirag127/oriz-layout/dist";
```

## Develop

```bash
# From an existing local oriz-kit workspace:
pnpm install
pnpm check
```

`pnpm check` runs lint, build, typecheck, unit tests and the demo check. Root build includes the active packages, Next demo and Astro documentation site. The demo check builds on the
static export in `examples/next-demo/out` and fails if any page loads more than 220 KB of gzipped
JavaScript. Run `pnpm check:budget <outDir>` for the same budget check on any static export.

`pnpm install` also installs Git hooks: a betterleaks secret scan and Biome on commit, lint on push.

## Releases (explicit manual gates)

The current `.github/workflows/release.yml` does not publish or open version PRs merely on a push.

1. Changesets record proposed package changes. Pushes to `main` select a mode; publish mode builds, checks and packs artifacts.
2. A version PR requires `workflow_dispatch` on `main`, `approve_version=true` and selected mode `version`.
3. Publication requires a successful pack job, `workflow_dispatch` on `main`, `approve_publish=true` and repository variable `NPM_TRUSTED_PUBLISHING=true`, plus npm trusted-publisher setup.
4. Publishing uses GitHub OIDC, not a long-lived npm token. Local `pnpm release` directly invokes `changeset publish`; it is not a dry run or a substitute for explicit authorization.

No release or downstream Renovate rollout is asserted here. Keep CLI/storage protocol names such as `oz-ai` and `oz-ai:settings` deliberate: package renaming does not authorize changing persisted data or command contracts.

### One-time publish setup

1. In GitHub repository settings under **Actions > General**, turn on **Allow GitHub Actions to create and approve pull requests**.
2. On npmjs.com, add a Trusted Publisher on each `@chirag127/*` package with repository `chirag127/oriz-kit` and workflow filename `release.yml`.
3. Add repository variable `NPM_TRUSTED_PUBLISHING=true` under **Settings > Secrets and variables > Actions > Variables** only when publishing is authorized. This variable alone does not enable publication: the manual approval gates above still apply.

## License

Original code is MIT licensed; retain the copyright and permission notice. Third-party code and notices retain their original terms; the extraction does not relicense them.
