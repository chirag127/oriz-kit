---
okf_version: "0.3"
title: oriz-kit knowledge index
description: Shared package knowledge and Astro documentation commands for the legacy direct oriz-kit checkout.
license: "AGPL-3.0-or-later"
---

# oriz-kit knowledge

- [architecture](architecture.md): packages, demo app, build output and release flow.
- [commands](commands.md): every repo command, what it checks and its healthy output.
- [shell-parts](shell-parts.md): shared header, sidebar, cards, TOC, footer and page frame (Astro and React).
- [decisions](decisions.md): owner decisions that shape the kit (grill rounds 18 and 19).
- Agent rules: `../AGENTS.md`.
- Location: legacy direct `subs/oriz-kit` checkout in [oriz-site](../../../okf/index.md). Current root site links use the kit inside `subs/oriz-misc/subs/oriz-kit`.
- Child package: [oriz-kit-packages-ai](../subs/oriz-kit-packages-ai/okf/index.md).
- Docs commands run in `site/`: `pnpm install`, `pnpm build`, `pnpm typecheck`, `pnpm lint`, and `pnpm test`. Root package scripts build and check the shared packages and demo.
- Push a child first, then update its pointer here and this checkout's pointer in oriz-site.
