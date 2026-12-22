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
- Family instructions: [oriz-site AGENTS.md](../../AGENTS.md).
- Workspace standards: [C:/ws/AGENTS.md](../../../../../../AGENTS.md).
- Put implementation details and review lessons in the owning repository bundle. Work in the child first, then update parent Git pointers bottom-up.

## Rules

- Shared packages belong in packages/; the documentation site is in site/. Respect each package manifest and release workflow.
- Keep framework-independent logic in shared packages. Do not publish packages or deploy without an explicit request.
- Keep credentials out of tracked files. Preserve existing child work. Do not create CLAUDE.md or log.md.
