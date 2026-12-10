# @chirag127/oriz-kit

Minimal shared TypeScript and Astro packages for `oriz.in` and related static sites.

## Packages

| Package                                              | What it does                                                                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@chirag127/seo`](./packages/seo/README.md)         | Meta tags, canonical URLs, JSON-LD builders, `@astrojs/sitemap` filter, `robots.txt` and `llms.txt` helpers, plus `<Seo />`.                |
| [`@chirag127/consent`](./packages/consent/README.md) | Small consent banner and gate: Cloudflare Web Analytics always, GA4 Consent Mode v2 and Microsoft Clarity only after consent, GPC honoured. |
| [`@chirag127/ads`](./packages/ads/README.md)         | Flag-gated, lazy-loaded ad slot (`IntersectionObserver`, off by default, off on Data Saver/2G, respects ads opt-out).                       |

## Quick start

```bash
pnpm install
pnpm check
```

## Releases (Changesets + npm trusted publishing)

1. Run `pnpm changeset` and commit the generated Markdown file.
2. Merge to `main`. The `Release` workflow opens a "Version Packages" pull request.
3. Merging that pull request builds, verifies, packs and publishes to npm using GitHub OIDC trusted publishing (no long-lived `NPM_TOKEN`).

### One-time publish setup

1. In GitHub repository settings under **Actions > General**, turn on **Allow GitHub Actions to create and approve pull requests**.
2. Create the initial `@chirag127/*` packages on npm (or configure Trusted Publishers in each package's settings on npmjs.com) with repository `chirag127/oriz-kit` and workflow filename `release.yml`.
3. Add repository variable `NPM_TRUSTED_PUBLISHING=true` under **Settings > Secrets and variables > Actions > Variables**. Until it is set, `Release` still packs and checks tarballs on `main` and skips the npm upload step.

## License

MIT
