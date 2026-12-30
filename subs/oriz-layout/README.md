# @chirag127/oriz-layout

Shared shadcn/ui site shell for Next.js static export (`output: 'export'`) sites. It has a full-width header with the global oriz.in sections, a left sidebar with the current app's grouped navigation (`sidebar-02` style collapsible groups), breadcrumbs, a footer, a light/dark theme toggle, a lazy Pagefind `Ctrl+K` search palette, and the neutral `oriz-pdf` Tailwind v4 theme CSS.

Nothing in the shell is sticky or fixed. The header and the sidebar scroll away with the page.

## Install

```bash
pnpm add @chirag127/oriz-layout
```

## Setup

### 1. Import the theme CSS

In `app/globals.css`:

```css
@import "tailwindcss";
@import "@chirag127/oriz-layout/theme.css";
```

`theme.css` (shipped as `dist/theme.css`) includes `@source "../dist"` so Tailwind v4 scans the compiled components automatically. If your bundler does not resolve package-relative `@source`, add `@source "../node_modules/@chirag127/oriz-layout/dist";` to `app/globals.css`.

### 2. Avoid theme flash in `app/layout.tsx`

```tsx
import { themeInitScript } from '@chirag127/oriz-layout';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
```

With no valid saved preference (or when storage is unavailable), the theme starts in light mode,
regardless of the operating system. A saved `light` or `dark` preference is respected; a saved
`system` preference follows the operating system. The light/dark toggle saves the choice only when
used. Choosing either mode replaces a previous `system` preference.

### 3. Wrap pages in `<SiteShell>`

```tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SiteShell, type SiteNav } from '@chirag127/oriz-layout';

const nav: SiteNav = {
  label: 'Documents',
  items: [{ title: 'All tools', href: '/' }],
  groups: [
    {
      title: 'Organize PDF',
      hub: { title: 'All PDF tools', href: '/pdf/' },
      items: [
        { title: 'Merge PDF', href: '/pdf/merge/' },
        { title: 'Split PDF', href: '/pdf/split/' },
      ],
    },
    { title: 'Invoice', items: [{ title: 'Invoice maker', href: '/invoice/' }] },
    { title: 'Resume', items: [{ title: 'Resume builder', href: '/resume/' }] },
  ],
  bottomItems: [{ title: 'Help', href: '/help/' }],
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <SiteShell
      brand={{ name: 'Oriz Documents', href: '/' }}
      nav={nav}
      currentPath={pathname}
      linkComponent={Link}
      breadcrumbs={[{ title: 'Home', href: '/' }, { title: 'Merge PDF' }]}
      footer={{
        brandName: 'Oriz',
        tagline: 'Free browser tools that keep files on your device.',
        columns: [{ title: 'Tools', items: [{ title: 'PDF tools', href: '/pdf/' }] }],
      }}
    >
      {children}
    </SiteShell>
  );
}
```

## What goes where

| Area | Shows | Prop |
| --- | --- | --- |
| Header (full width, top) | Logo and site name, global sections, search button, settings gear, theme toggle | `brand`, `sections`, `headerActions`, `settingsHref` |
| Sidebar (left) | The current app's own links and groups | `nav`, `sidebarHeader`, `sidebarFooter` |
| Main | Breadcrumbs, then the page | `breadcrumbs`, `contentWidth`, `children` |
| Footer | Brand, tagline, link columns | `footer` |

## `SiteShell` props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `brand` | `{ name; href?; icon? }` | required | `icon` is the logo element. |
| `nav` | `SiteNav` | none | No sidebar when it has no links. |
| `sections` | `readonly NavItem[]` | `ORIZ_SECTIONS` | Tools, Blog, Data, Cards, Help on `https://oriz.in`. Pass `[]` to hide. On oriz.in itself pass `orizSections('')` for relative, highlightable links. AI is not a section; it lives on the settings page. |
| `settingsHref` | `string \| false` | `ORIZ_SETTINGS_HREF` | Gear icon link next to the theme toggle, to `https://oriz.in/settings/` (AI and account settings). On oriz.in itself pass `orizSettingsHref('')`. `false` hides it. |
| `headerActions` | `ReactNode` | none | Shown before the settings gear and the theme toggle. |
| `sidebarHeader`, `sidebarFooter` | `ReactNode` | none | Shown above and below the sidebar nav, also in the drawer. Hidden in the collapsed rail. |
| `collapsible` | `boolean` | `true` | Shows the "Collapse sidebar" / "Expand sidebar" button at the top of the desktop sidebar. `false` keeps the sidebar always expanded and ignores the stored state. |
| `defaultSidebarCollapsed` | `boolean` | `false` | State for the first render and when nothing is stored. The stored choice is read after mount, so the static HTML always matches this value. |
| `currentPath` | `string` | `'/'` | Marks the active link, opens its group, highlights the header section. |
| `breadcrumbs` | `readonly Crumb[]` | `[]` | `{ title; href? }`; the last one is the current page. |
| `footer` | `SiteFooterProps` | none | Omit to skip the footer. |
| `search` | `SiteSearchConfig \| false` | `{}` | Pagefind options: `bundlePath`, `loadPagefind`, `label`, `placeholder`, `maxResults`, `debounceMs`, `onNavigate`. |
| `contentWidth` | `'default' \| 'prose' \| 'full'` | `'default'` | `max-w-5xl` (1024px), `max-w-3xl`, or full width. |
| `showThemeToggle` | `boolean` | `true` | |
| `linkComponent` | `LinkComponent` | `'a'` | Pass `next/link`. |
| `mainClassName` | `string` | none | Extra classes on the content column. |

## Nav config

```ts
interface SiteNav {
  label?: string;                    // <nav> label, default "App"
  items?: readonly NavItem[];        // links above the groups
  groups?: readonly NavGroup[];      // collapsible groups
  bottomItems?: readonly NavItem[];  // links below a separator
}

interface NavGroup {
  title: string;
  items: NavItem[];
  icon?: ReactNode;
  hub?: NavItem;         // shown last; any page under its path opens the group
  defaultOpen?: boolean; // open even when the current page is elsewhere
}

interface NavItem {
  title: string;
  href: string;
  icon?: ReactNode;
  badge?: ReactNode;
}
```

The group that holds the current page starts open. Other groups start closed unless `defaultOpen` is set.

## Layout behavior

- **Header**: full width, not sticky. The sections show from `1024px` (`lg:`). Below that, a menu button opens the drawer. The settings gear and the theme toggle show at every width.
- **Sidebar**: a plain `<aside>`, `16rem` wide from `1024px` (collapsible, see below), not sticky. Below `1024px` it is hidden and its nav appears in a left drawer (shadcn `Sheet`), followed by the global sections. The drawer closes when a link is clicked.
- **Collapsible sidebar**: the toggle at the top of the desktop sidebar switches between `16rem` (`w-64`) and an icon rail of `3.5rem` (`w-14`). The `<aside data-slot="site-sidebar">` carries `data-state="expanded|collapsed"`, and the toggle has `aria-expanded` and `aria-controls`. In the rail, labels stay as accessible names but are visually hidden, group items are hidden, and items without an icon show their first letter.
- **Remembered state**: the choice is saved in `localStorage` under `oriz:sidebar-collapsed` (`'true'` or `'false'`, exported as `SIDEBAR_COLLAPSED_STORAGE_KEY`). Every storage call is wrapped in `try/catch`, so blocked storage only loses the memory.
- **Peek**: a collapsed sidebar opens temporarily after a 150 ms hover (`SIDEBAR_PEEK_DELAY_MS`) or when keyboard focus moves into it, and closes when both the pointer and the focus have left, or on Escape. While open it has `data-peek="true"`. The aside keeps its rail width and the full panel is an `absolute` overlay, so the content does not move. Nothing is `fixed` or `sticky`.
- **Tooltips**: Base UI (`@base-ui/react`) tooltips show the label on the right of rail links and group triggers (only while collapsed), and below the header icon buttons: menu, search (below `768px`), settings gear and theme toggle. `@chirag127/oriz-layout/ui/tooltip` exports `TooltipProvider`, `Tooltip`, `TooltipTrigger` (use `render={<a ... />}` instead of Radix `asChild`) and `TooltipContent` (`side`, `sideOffset`, `align`, `alignOffset`). Base UI loads in its own chunk right after hydration (so it stays out of the first-paint JS budget); until then controls render without a tooltip. Call `preloadTooltips()` to load it earlier; `useTooltipModule()` returns the module once loaded.
- **Motion**: hover and `focus-visible` states use the accent colors, the sidebar width animates for 200 ms, the group chevron rotates, and tooltips fade and zoom in. Every animated element has `motion-reduce:` classes, and `theme.css` cuts transition and animation times to near zero for the sidebar and tooltips under `prefers-reduced-motion: reduce`.
- **Content width**: centered, `max-w-5xl` (1024px) by default.
- **Search**: `Ctrl+K` / `Cmd+K` or the header search button opens `SearchPalette`. Neither the `cmdk` dialog chunk nor `/pagefind/pagefind.js` loads until the palette opens. Build the index after `next build` with `pagefind --site out`.
- **Pieces**: `SiteHeader`, `SidebarNav`, `SiteBreadcrumbs`, `SiteFooter`, `SearchPalette` and `ThemeToggle` are exported on their own. shadcn/ui primitives are under `@chirag127/oriz-layout/ui/*` (for example `@chirag127/oriz-layout/ui/sheet`).
