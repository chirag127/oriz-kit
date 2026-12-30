# @chirag127/oriz-react

Reusable React page frame, header, sidebar, link cards, landing sections, table of contents and footer.
Astro components live in `@chirag127/oriz-astro`; primitives live in `@chirag127/oriz-ui`.
Identity is caller-owned. Set header `name` and `homeHref`, and footer `home`, `legal`, `license`,
`sourceHref` and `copyright` explicitly. Oriz sites opt in with `orizFooter` and `orizSite` from
`@chirag127/oriz-brand`; unrelated sites need no preset.

## Setup (every site)

Site CSS, in this order:

```css
@import "@chirag127/oriz-theme/globals.css";
@import "@chirag127/oriz-theme/shell.css";
@import "@chirag127/oriz-react/sources.css";
```

Astro sites use `@chirag127/oriz-astro/sources.css` instead of the React source entry; sites using both
renderers may import both. `shell.css` supplies shared presentation only. Each renderer's `sources.css`
registers its own package files and imports core, search and UI source entries by package name. This
includes primitive button classes without assuming the packages are adjacent on disk. Do not substitute
cross-package filesystem `@source` paths or register only the renderer's files: its dependency classes
must also be generated.

Do not override `--radius` to change nav buttons. Shell nav items, search, theme and menu buttons use a fixed
`rounded-[0.5rem]` (rounded-md at the default radius), so a site radius cannot turn them into pills.

The shared frame keeps its header and sidebar nonsticky. Phone menus stay within the viewport; cards wrap long
text; reading content can opt into `.oriz-reading` for 18px text and balanced headings. Kit controls and links
retain visible keyboard focus, including Windows high-contrast mode, and kit overlays respect reduced motion.
`BaseLayout` and the React `themeInitScript` synchronize the selected theme with native controls and browser
chrome before hydration. A missing or unreadable preference defaults to Light; an explicit System choice follows
the device theme. Put the React script after your theme-color metadata in the document head.

## Local build and package

From the kit root, run `pnpm -r --filter @chirag127/oriz-react... build` before starting a linked React site.
For an Astro site, use `pnpm -r --filter @chirag127/oriz-astro... build`.
The Astro package ships its complete `src` helper closure and imports its compiled model from `dist`.
Run `pnpm --dir subs/oriz-react test` after dependency builds for renderer and package-consumer checks.

A leaf using a `file:` dependency may still have an older installed snapshot after this checkout is built.
`@chirag127/oriz-astro` owns `src/NavItems.astro` and includes it in its published `src` directory;
`@chirag127/oriz-core` owns `dist/classes.js`, exposed through `@chirag127/oriz-core/classes`.
Refresh the leaf's local dependencies through its package manager only with installation approval;
do not copy individual files into `node_modules` or add source aliases.
A workspace link resolves this checkout directly; a copied `file:` snapshot must be refreshed separately.

With separate installation approval, a leaf can try the following from its site directory after the canonical
renderer and dependency builds. This uses only the local store, skips lifecycle scripts, and refuses a lockfile change:

```sh
pnpm install --offline --frozen-lockfile --ignore-scripts --force
```

It reinstalls that site's locked dependencies, not just the renderer. Stop if the local store is incomplete or the
lockfile is incompatible; do not remove `--offline` or silently rewrite the lockfile. Verify that the installed
Astro package contains `src/NavItems.astro` and the core package contains `dist/classes.js`, then exercise the real page. A stale `file:`
resolution may require a separately approved lockfile refresh; the command above is not proof of adoption.
Installing the checked tarball instead changes the dependency declaration and lockfile and also needs approval.
Linked consumers must resolve React and React DOM to one instance; missing-file refresh and duplicate-React SSR
errors are separate problems. Do not treat a source alias or Vite dedupe alone as proof that either is fixed.

## Parts

| Part | Astro | React (`@chirag127/oriz-react`) |
| --- | --- | --- |
| Page frame | `PageFrame.astro` | `OrizPageFrame` |
| Header | `Header.astro` | `OrizHeader` |
| Sidebar | `Sidebar.astro` | `OrizSidebar` |
| Link card grid | `CardGrid.astro`, `LinkCard.astro` | `OrizCardGrid`, `OrizLinkCard` |
| Landing hero | `LandingHero.astro` | `OrizLandingHero` |
| Task navigation | `TaskPanel.astro` | `OrizTaskPanel` |
| Section heading | `SectionHeading.astro` | `OrizSectionHeading` |
| Factual summary | `StatPanel.astro` | `OrizStatPanel` |
| On this page | `Toc.astro` | `OrizToc` |
| Footer | `Footer.astro` | `OrizFooter` |

Astro and React parts render the same HTML and the same classes (a test compares them). All classes live in
`@chirag127/oriz-core/classes` (also exported as `shellClasses`); models live in `@chirag127/oriz-core`.

### Header props

| Prop | Type | Notes |
| --- | --- | --- |
| `name` | `string` | Site name, for example `Oriz Text Tools`. |
| `homeHref` | `string` | Logo link. |
| `section` | `string?` | Optional label after the caller's site name. |
| `nav` | `NavItem[]?` | Section home first, then section links. A repeated label is dropped. |
| `tools` | `NavItem[]?` | Optional dropdown after the nav. Items already in `nav` are dropped. |
| `toolsLabel` | `string?` | Dropdown label. Default `More tools`. A label that repeats a nav label becomes `More tools`. |
| `searchItems` | `PaletteItem[]?` | Extra entries for the one kit search: `{ label, href, group?, hint? }`. |
| `sidebar` | `SidebarProps?` | Sidebar items and groups for the phone menu. `PageFrame` fills it for you. |
| `navLabel`, `allLabel`, `searchLabel` | `string?` | Landmark label (`Sections`), phone-menu home label (`Home`), search label (`Search`). The phone-menu home link is left out when its label repeats another menu label. |
| `currentPath` | `string?` | Astro: default `Astro.url.pathname` under the site URL prefix (below). An explicit value wins. React: pass `usePathname()`. |
| `pathPrefix` | `string?` | URL prefix the site is served under, for example `/shop`. Added to the current path unless it already starts with it. Astro default: the Astro `base`, else the `ORIZ_PATH_PREFIX` build variable (the same rule as the BaseLayout canonical URL); it is not added to an explicit `currentPath`. React default: none. |

Current page under a URL prefix: a site built at `/` but served at `/shop/` sets `ORIZ_PATH_PREFIX=/shop` at build
time (or an Astro `base`). Header, Sidebar and PageFrame then mark `/shop/deals/` as current on the page built as
`/deals/`, with no `currentPath` prop. Sites that pass `currentPath` by hand keep working.

Phone menu: sidebar groups marked `collapsible` are `<details>` groups in the phone menu too, open when they hold
the current page.

Astro slot `actions` (React prop `actions`) adds buttons before search. Do not add a second search box: put
site entries (docs sections, posts) into `searchItems`.

Pattern: `nav` = section home plus its main pages; `tools` = the rest under "More tools".
Do not put both "Tools" (`/tools/`) and a "Tools" dropdown in one header.

### Sidebar props

`items?: SidebarItem[]` (no heading), `groups?: { label, items, collapsible?, open? }[]`, `label?` (default
`Sidebar`), `currentPath?`, `pathPrefix?` (same rule as the header). A group with `collapsible: true` is a
`<details>`; it starts open when it holds the current page. The current item gets `bg-muted font-medium` and
`aria-current="page"`. Hidden below md (the items move into the header menu). Not sticky.

A `SidebarItem` is a `NavItem` with optional child items: `{ label, href, items?: NavItem[] }`. The children show
one level deeper under the parent while the parent or a child is the current page (sidebar and phone menu).

### LinkCard and CardGrid props

`LinkCard`: `title`, `href`, `description?`, `icon?` (a lucide-react component; Astro also has an `icon`
slot), `badge?` (string or number), `arrow?`, `external?`. `CardGrid`: `items: LinkCardItem[]`, `cols?: 2 | 3 | 4`
(default 3), `label?`. Look: shadcn card, `rounded-xl border`, hover `bg-muted/50`. `CategoryGrid` and the
`ToolPage` "Related tools" list use it.

External links: `external: true`, or an absolute `http(s)://` (or `//`) URL to a host other than oriz.in and its
subdomains, opens in a new tab with `rel="noopener noreferrer"`, an external-link icon and the screen-reader text
"(opens in a new tab)". `external: false` keeps such a link in the same tab.

### TaskPanel and LandingHero props

`TaskPanel`: `label` (visible heading and navigation name), `items: readonly TaskItem[]`, and optional
`link: LandingLinkItem` for a next destination below the list. Each readonly task has `title`, `description`,
`href`, and optional `icon`, `tone` (`violet`, `blue`, `emerald`, `amber`, `rose`) and `external`.
Rows are full-width native links, not buttons or individual cards. Tone accents supplement readable labels;
new-tab indicators and overrides follow the LinkCard policy above. An empty list renders no panel.

`LandingHero`: `titleId`, `title`, optional `titleAccent` (a neutral second line), `eyebrow`, `description`,
`actions: readonly LandingAction[]`, `tasks: TaskPanelProps`, and `summary: StatPanelProps`.
The open hero keeps actions before task rows in reading and tab order. `tasks` and `summary` are independent:
either can be omitted, and both can be supplied. Existing summary consumers keep their labelled definition list.
Actions accept `label`, `href`, optional `arrow` (`right` or `down`), `external`, and `variant` (`primary` or `secondary`).
React landing parts accept `linkComponent` for root-relative same-tab links; new-tab links always use native anchors.

For compact secondary directories, wrap `CardGrid` in `shellClasses.landing.list`. The shared treatment uses
open divided rows instead of boxed cards, with two columns when space allows. No site CSS override is needed.

### ToolPage props

`related?` takes kit `LinkCardItem[]` or the old `{ name, tagline, href }[]` (shown as cards with an arrow). The
"How to" steps are non-link cards with the same look (`rounded-xl border bg-card`).

### Toc props

`items: { id, label, depth? }[]`, `title?` (default `On this page`). Right column only, hidden below lg, not
sticky. Links have `data-toc="<id>"` for an optional scroll-spy script.

### Footer props

`name`, `blurb`, `sectionTitle?`, `links?`, `toolsTitle?`, `tools?`, `more?`, `credit?`,
`home?`, `legal?`, `license?`, `sourceHref?`, `copyright?`, and `legalBase?` are caller-owned.
No home, legal destinations, license, source URL or copyright identity is supplied implicitly.
`orizFooter` from `@chirag127/oriz-brand` opts into Oriz defaults. Columns with the same title merge,
and duplicate destinations are dropped while preserving unique footer landmark labels.

Astro components require Astro, React, React DOM and lucide-react: icons and the search island are React-based.
The theme's compiled static CSS needs none of those runtimes or the optional Tailwind tooling.

### PageFrame props

All `BaseLayout` props (`title`, `description`, `siteName`, `siteUrl`, `jsonLd?`, `breadcrumbs?`,
`isAppPage?`, `noindex?`, `ogImage?`, `twitterCard?`: `'summary'` (default) or `'summary_large_image'`) plus `header: HeaderProps`, `sidebar?: SidebarProps`,
`toc?: TocItem[]`, `tocTitle?`, `footer: FooterProps`. Slots: default, `head`, `header-actions`, `aside`,
`after-main`, `body-end`. Width: content `max-w-7xl`; with a TOC, two columns `minmax(0,1fr) 17rem` from lg.
Padding: `px-4 py-6 sm:px-6 lg:px-8`.

## Astro usage

```astro
---
import '~/styles/global.css';
import PageFrame from '@chirag127/oriz-astro/PageFrame.astro';
import CardGrid from '@chirag127/oriz-astro/CardGrid.astro';
import { FileTextIcon } from 'lucide-react';
---
<PageFrame
  title="Text tools | Oriz" description="Free text tools." siteName="Oriz Text Tools" siteUrl="https://oriz.in"
  header={{ name: 'Oriz Text Tools', homeHref: '/tools/text/', nav: [{ label: 'Text tools', href: '/tools/text/' }], tools }}
  sidebar={{ groups: [{ label: 'Counting', items: [{ label: 'Word counter', href: '/tools/text/word-counter/' }] }] }}
  footer={{ name: 'Oriz Text Tools', blurb: 'Free text tools that run in your browser.' }}
>
  <h1>Text tools</h1>
  <CardGrid items={[{ title: 'Word counter', href: '/tools/text/word-counter/', description: 'Count words.', icon: FileTextIcon, arrow: true }]} />
</PageFrame>
```

Article pages pass `toc={[{ id: 'setup', label: 'Setup' }]}`. `GuideLayout` already puts its TOC in the
right column.

## React usage (Next.js, Vite)

```tsx
import { OrizCardGrid, OrizPageFrame, shellClasses, themeInitScript } from '@chirag127/oriz-react';

// <head>: <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
// <body className={shellClasses.frame.body}>
<OrizPageFrame currentPath={pathname} header={{ name: 'Oriz Chat', homeHref: '/apps/chat/' }} footer={{ name: 'Oriz Chat', blurb: 'Chat in your browser.' }}>
  <OrizCardGrid items={cards} cols={2} />
</OrizPageFrame>
```

`OrizHeader` is a client component (theme menu, Ctrl+K palette). The others have no hooks.

- `OrizBreadcrumbs` (`items: NavItem[]`) renders the same HTML as `Breadcrumbs.astro`.
- `linkComponent` (on `OrizPageFrame`, `OrizHeader`, `OrizSidebar`, `OrizFooter`, `OrizCardGrid`, `OrizLinkCard`,
  `OrizBreadcrumbs`, `OrizLandingHero`, `OrizTaskPanel`, `OrizStatPanel`, `OrizSectionHeading`): a router link such as Next.js `next/link`, used for root-relative links only. Default: a
  plain `<a>`. External card links always stay a plain `<a>`.
- `pathPrefix` on `OrizPageFrame`, `OrizHeader` and `OrizSidebar`: added to `currentPath` unless it starts with it.
  With Next.js `basePath`, `usePathname()` already leaves the base out of both the path and your hrefs, so you do
  not need it.

Peers: `react`, `react-dom` and `lucide-react` (`^1.89.0`). Astro is a peer of the separate `oriz-astro` package, not this React renderer package.

The demo page `examples/next-demo/app/shell/` and the docs page `site/src/pages/shell.astro` show every part.

## AdSlot (FR-87)

`AdSlot.astro` renders nothing unless the build has `PUBLIC_ADS_ENABLED=true` and `PUBLIC_ADSENSE_CLIENT=ca-pub-...`.
When rendered, the slot stays hidden and no AdSense script loads unless a stored choice
(`oriz_consent_v1`) has `adsOptOut: false`. The kit has no banner that writes this choice, so ads stay off; Data Saver also keeps ads off. Place it in the `after-main` slot or
below content, never inside a tool area (`data-oriz-tool`, forms, dialogs): such slots are skipped at run time.
The kit does not ship an `ads.txt.template`. After AdSense approval, the consuming site owns its public
`ads.txt` file and must use the publisher line supplied for that site's account. Ads stay off by default.

## Analytics (FR-85)

`BaseLayout` renders `Analytics`. It loads only the Cloudflare Web Analytics beacon, set by `PUBLIC_CF_BEACON`. The beacon is anonymous and sets no cookies, so it loads on every page with no consent step. Empty means nothing loads. There is no consent or cookie banner, no GA4 and no PostHog (owner decision 2026-12-20).
