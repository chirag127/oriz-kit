# oriz-kit agent instructions

## Commands

Run in `.`; commands come from `package.json`.

- Install: `pnpm install`.
- build: `pnpm run build`.
- typecheck: `pnpm run typecheck`.
- check: `pnpm run check`.
- lint: `pnpm run lint`.
- test: `pnpm run test`.
- check:budget: `pnpm run check:budget`.

## Ownership

- This scope is `subs/oriz-kit` inside the ORIZ family.
- Repository knowledge: [okf/index.md](./okf/index.md).
- Umbrella layout and checkout prerequisites: [packages README](../../README.md).
- Put implementation details and review lessons in the owning repository bundle. Work in the child first, then update parent Git pointers bottom-up.

## Rules

- The 21 active packages belong in `subs/oriz-*`; `site/` is Astro documentation and `examples/next-demo/` is an optional Next consumer. Framework-free, React and Astro entries are optional per consumer.
- Treat the extraction as an unreleased local artifact. Caller migration and legacy `packages/` / `subs/oriz-kit-packages-ai` ownership remain unresolved; do not infer registration, publication, fleet rollout or clean-clone readiness.
- Preserve intentional CLI/storage protocol names (including `oz-ai` and `oz-ai:settings`). Keep original MIT notices and third-party terms.
- Release version PRs and publication require separate explicit manual workflow approvals on `main`; publication also requires the trusted-publishing variable and successful pack. Local release commands still require authorization.
- Keep framework-independent logic in shared packages. Do not publish packages or deploy without an explicit request.
- Keep credentials out of tracked files. Preserve existing child work. Do not create CLAUDE.md or log.md.
