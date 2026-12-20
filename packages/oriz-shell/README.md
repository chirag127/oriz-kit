# @chirag127/oriz-shell

The shared Oriz site shell for Astro and React: page frame, header, sidebar, link cards, "On this page" list
and footer, plus `BaseLayout`, `ToolLayout`, `ToolPage`, `GuideLayout` and shadcn/ui components (built JS).
Every Oriz site uses the same parts, so every site has the same header, sidebar, cards and frame.

## Setup (every site)

Site CSS, in this order:

```css
@import "@chirag127/oriz-design/globals.css";
@import "@chirag127/oriz-shell/shell.css";
```

`shell.css` adds `@source` for the built JS (`dist`) and the source (`src`), so Tailwind generates every shell
class. Do not replace it with a hand-written `@source` that lists only `src` or only `src/astro`: the shadcn
button classes live in `dist/ui/button.js`, and without them buttons lose their height and keep a 1px border
(the "bordered oval" nav buttons seen on /tools/text/, /tools/calc/ and /apps/chat/ in December 2026).

Do not override `--radius` to change nav buttons. Shell nav items, search, theme and menu buttons use a fixed
`rounded-[0.5rem]` (rounded-md at the default radius), so a site radius cannot turn them into pills.

## Parts

| Part | Astro | React (`@chirag127/oriz-shell/react`) |
| --- | --- | --- |
| Page frame | `PageFrame.astro` | `OrizPageFrame` |
| Header | `Header.astro` | `OrizHeader` |
| Sidebar | `Sidebar.astro` | `OrizSidebar` |
| Link card grid | `CardGrid.astro`, `LinkCard.astro` | `OrizCardGrid`, `OrizLinkCard` |
| On this page | `Toc.astro` | `OrizToc` |
| Footer | `Footer.astro` | `OrizFooter` |

Astro and React parts render the same HTML and the same classes (a test compares them). All classes live in
`src/shell/classes.ts` (exported as `shellClasses`); the item logic lives in `src/shell/model.ts`.

### Header props

| Prop | Type | Notes |
| --- | --- | --- |
| `name` | `string` | Site name, for example `Oriz Text Tools`. |
| `homeHref` | `string` | Logo link. |
| `section` | `string?` | Label after "Oriz". Default: `name` without "Oriz". |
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

### ToolPage props

`related?` takes kit `LinkCardItem[]` or the old `{ name, tagline, href }[]` (shown as cards with an arrow). The
"How to" steps are non-link cards with the same look (`rounded-xl border bg-card`).

### Toc props

`items: { id, label, depth? }[]`, `title?` (default `On this page`). Right column only, hidden below lg, not
sticky. Links have `data-toc="<id>"` for an optional scroll-spy script.

### Footer props

`name`, `blurb`, `sectionTitle?`, `links?`, `toolsTitle?`, `tools?`, `more?`, `credit?`, `sourceHref?`
(default `https://github.com/chirag127`), `legalBase?` (default `''`, so links stay `/legal/...`; a site on another
domain passes `https://oriz.in`). The bottom line says "Open source under AGPL-3.0-or-later".
Legal column: Privacy policy, Terms of use, Cookies (`/legal/cookies/`). An old "Source code (MIT)" label
loses the "(MIT)".

The kit always adds a "More" column with "Oriz home". A site column titled "More" (or "Legal") joins the kit
column of that name, and site columns with the same title join each other, so every "Footer: ..." landmark label
is unique. A link whose href is already in the footer (for example a second "Oriz home") is dropped.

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
import PageFrame from '@chirag127/oriz-shell/PageFrame.astro';
import CardGrid from '@chirag127/oriz-shell/CardGrid.astro';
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
import { OrizCardGrid, OrizPageFrame, shellClasses, themeInitScript } from '@chirag127/oriz-shell/react';

// <head>: <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
// <body className={shellClasses.frame.body}>
<OrizPageFrame currentPath={pathname} header={{ name: 'Oriz Chat', homeHref: '/apps/chat/' }} footer={{ name: 'Oriz Chat', blurb: 'Chat in your browser.' }}>
  <OrizCardGrid items={cards} cols={2} />
</OrizPageFrame>
```

`OrizHeader` is a client component (theme menu, Ctrl+K palette). The others have no hooks.

- `OrizBreadcrumbs` (`items: NavItem[]`) renders the same HTML as `Breadcrumbs.astro`.
- `linkComponent` (on `OrizPageFrame`, `OrizHeader`, `OrizSidebar`, `OrizFooter`, `OrizCardGrid`, `OrizLinkCard`,
  `OrizBreadcrumbs`): a router link such as Next.js `next/link`, used for root-relative links only. Default: a
  plain `<a>`. External card links always stay a plain `<a>`.
- `pathPrefix` on `OrizPageFrame`, `OrizHeader` and `OrizSidebar`: added to `currentPath` unless it starts with it.
  With Next.js `basePath`, `usePathname()` already leaves the base out of both the path and your hrefs, so you do
  not need it.

Peers: `react`, `react-dom` and `lucide-react` (`^1.89.0`). `astro` is an optional peer, needed only for the
`.astro` parts, so React-only sites do not install it.

The demo page `examples/next-demo/app/(oriz)/shell/` and the docs page `site/src/pages/shell.astro` show every part.

## AdSlot (FR-87)

`AdSlot.astro` renders nothing unless the build has `PUBLIC_ADS_ENABLED=true` and `PUBLIC_ADSENSE_CLIENT=ca-pub-...`.
When rendered, the slot stays hidden and no AdSense script loads unless a stored choice
(`oriz_consent_v1`) has `adsOptOut: false`. The kit has no banner that writes this choice, so ads stay off; Data Saver also keeps ads off. Place it in the `after-main` slot or
below content, never inside a tool area (`data-oriz-tool`, forms, dialogs): such slots are skipped at run time.
`ads.txt.template` holds the `ads.txt` line; copy it to `site/public/ads.txt` only after AdSense approval. Ads stay off by default.

## Analytics (FR-85)

`BaseLayout` renders `Analytics`. It loads only the Cloudflare Web Analytics beacon, set by `PUBLIC_CF_BEACON`. The beacon is anonymous and sets no cookies, so it loads on every page with no consent step. Empty means nothing loads. There is no consent or cookie banner, no GA4 and no PostHog (owner decision 2026-12-20).
