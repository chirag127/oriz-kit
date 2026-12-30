---
okf_version: "0.3"
title: oriz-kit knowledge index
description: Shared package knowledge and Astro documentation commands for the reusable oriz-kit workspace.
license: "MIT"
---

# oriz-kit knowledge

- [architecture](architecture.md) - How the oriz-kit packages, the demo app, the checks and the release flow fit together.
- [commands](commands.md) - Repo commands, what each one checks and what healthy output looks like.
- [shell-parts](shell-parts.md): shared header, sidebar, cards, TOC, footer and page frame (Astro and React).
- [decisions](decisions.md): owner decisions that shape the kit (grill rounds 18 and 19).
- Agent rules: `../AGENTS.md`.
- Location: `subs/oriz-kit` in the public packages umbrella. The 21 active package manifests are in `subs/oriz-*`, including optional framework-free, React and Astro entries; see [architecture](architecture.md).
- Legacy `packages/` and `subs/oriz-kit-packages-ai` ownership and caller migration remain unresolved; neither is the active package inventory.
- Docs commands run in `site/`: `pnpm install`, `pnpm build`, `pnpm typecheck`, `pnpm lint`, and `pnpm test`. Root package scripts build and check the shared packages and demo.
- This is an unreleased local extraction, not evidence of Git registration, clean-clone reproducibility, publication or consumer rollout. Package builds do not deploy or publish. These notes are source-derived, not verified knowledge.
