---
'@chirag127/oriz-shell': minor
---

Shared shell parts for every Oriz site (owner decision 2026-12-20), for Astro and React.

- New Astro parts: `PageFrame.astro`, `CardGrid.astro`, `LinkCard.astro`, `Toc.astro`. New React export `@chirag127/oriz-shell/react` with `OrizPageFrame`, `OrizHeader`, `OrizSidebar`, `OrizCardGrid`, `OrizLinkCard`, `OrizToc`, `OrizFooter`. Astro and React render the same HTML and classes.
- New `shell.css` with `@source` for `dist` and `src`. Sites import it after `oriz-design/globals.css`.
- Header: ghost nav items with no border and a fixed `rounded-[0.5rem]`, current page `bg-muted`; one outline search button and one theme button of the same height; rounded-md square logo; not sticky at any width. Repeated nav labels are dropped and the dropdown is named "More tools" (`toolsLabel`). New `searchItems` prop feeds site entries into the one Ctrl+K search. New `sidebar` prop puts sidebar items and groups into the phone menu.
- Sidebar: optional `groups` with a muted heading, and `collapsible` groups (`<details>`). Default landmark label is now "Sidebar".
- Footer: says "Open source under AGPL-3.0-or-later"; the legal link is now named "Cookies"; "(MIT)" is dropped from old link labels.
- `GuideLayout` puts "On this page" in the right column (hidden below lg, not sticky). `CategoryGrid` uses the kit link card.
- New exports: `shellClasses`, `headerModel`, `sidebarSections`, `footerColumns`, `isCurrentPath`, `initShellMenus`, `themeInitScript`, `ORIZ_LICENSE`, and the types `HeaderProps`, `SidebarProps`, `SidebarNavGroup`, `FooterProps`, `LinkCardItem`, `TocItem`, `PaletteItem`.
