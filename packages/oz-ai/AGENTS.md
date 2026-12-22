# oz-ai agent instructions

## Commands

Run in `.`; commands come from `package.json`.

- Install: `npm ci`.
- build: `npm run build`.
- typecheck: `npm run typecheck`.
- lint: `npm run lint`.
- test: `npm run test`.
- size: `npm run size`.

## Ownership

- This scope is `subs/oriz-kit/packages/oz-ai` inside the ORIZ family.
- Repository knowledge: [okf/index.md](../../okf/index.md).
- Family instructions: [oriz-site AGENTS.md](../../../../AGENTS.md).
- Workspace standards: [C:/ws/AGENTS.md](../../../../../../../../AGENTS.md).
- Parent instructions: [AGENTS.md](../../AGENTS.md).
- Parent bundle: [okf/index.md](../../okf/index.md).
- Put implementation details and review lessons in the owning repository bundle. Work in the child first, then update parent Git pointers bottom-up.

## Rules

- No server or proxy of our own; runtime entries share the chain through a pluggable transport and settings store.
- Use plain HTTPS only. No CAPTCHA solving, fingerprint evasion, cookie harvesting, or spoofed user agents.
- Keys and cookies come from user configuration. Only the CLI reads environment variables. Never log prompts, keys, or cookies.
- Keep browser, userscript, extension, and Worker entries free of Node imports. Never import vscode; accept its APIs as arguments.
- Share keys across runtimes only when shareKeys is true. Mock fetch in tests; do not add runtime dependencies or publish from an agent session.
- Do not run workerd or Wrangler dev on the owner's Windows PC; use the documented mocked Worker tests.
- Keep credentials out of tracked files. Preserve existing child work. Do not create CLAUDE.md or log.md.
