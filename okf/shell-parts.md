---
type: Architecture
title: Oriz shell parts
description: "The shared header, sidebar, link cards, table of contents, footer and page frame that every Oriz site uses, for Astro and React."
tags: [oriz-shell, layout, header, sidebar, cards, footer, react, astro]
generated: { by: "omp/sap-aic/gpt-6-astra", at: "2026-12-29T00:00:00Z" }
status: draft
sources:
  - id: package-manifests
    resource: ../subs/
    title: Extracted package manifests and source
x-legacy-updated: 2026-12-21
---

# Oriz shell parts

Owner decision 2026-12-20: every Oriz site has the same header, sidebar, cards and page frame.
They now live in the independent `subs/oriz-core`, `subs/oriz-browser`, `subs/oriz-ui`, `subs/oriz-search`, `subs/oriz-react`, `subs/oriz-astro`, and `subs/oriz-theme` packages. Usage and props: `subs/oriz-react/README.md`. Oriz identity is an opt-in `subs/oriz-brand` preset. The implementation notes below describe the historical monolithic layout, not current import paths.

The extracted package boundaries above come from the local manifests and source.[^package-manifests] Builds and consumer parity checks have not been run for this extraction.

[^package-manifests]: Extracted package manifests and source under `../subs/`.

## How it is built

- `src/shell/classes.ts` holds every Tailwind class of the parts. `src/shell/model.ts` holds the item logic
  (dedupe, current page, phone menu, search entries, footer columns, legal links, license).
- Astro parts (`src/astro/PageFrame.astro`, `Header.astro`, `Sidebar.astro`, `CardGrid.astro`, `LinkCard.astro`,
  `Toc.astro`, `Footer.astro`) and React parts (`src/react/*.tsx`, export `@chirag127/oriz-shell/react`) both read
  those two files. `test/parts.test.ts` renders both and checks that the HTML structure and classes match.
- `shell.css` adds `@source "./dist"` and `@source "./src"`. Sites import it after `oriz-design/globals.css`.

## Rules the parts enforce

- Nav items: ghost, no border, fixed `rounded-[0.5rem]`, `h-9`; current page `bg-muted`. No `rounded-full`.
- One outline search button and one theme icon button, both `h-9` on desktop and 44px on phones.
- Logo: rounded-md square. Header and sidebar are not sticky at any width.
- A nav item with a repeated label is dropped. The dropdown defaults to "More tools".
- Sites add search entries with `searchItems`; there is no second search box.
- Sidebar items and groups also appear in the header phone menu.
- "On this page" sits in the right column, hidden below lg.
- Footer identity, home, legal links, license and copyright are caller-owned; the optional Oriz preset supplies MIT and Oriz legal destinations.

## Cause of the bordered oval nav buttons (December 2026)

Sites such as `/tools/text/`, `/tools/calc/` and `/apps/chat/` had `@source '../../node_modules/@chirag127/oriz-shell/src';`
only. The shadcn button classes (`border-transparent`, `h-8`, `size-9`, `bg-clip-padding`) live in
`dist/ui/button.js`, so Tailwind never generated them. The nav links kept the `border` class (1px) with no height,
and looked like bordered ovals. Fix on the site side: `@import "@chirag127/oriz-shell/shell.css";`. The new parts
also keep their classes in `src/shell/classes.ts`, so even the old `@source .../src` line generates them.
