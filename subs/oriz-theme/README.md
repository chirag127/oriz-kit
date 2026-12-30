# @chirag127/oriz-theme

Canonical Oriz light/dark theme: warm stone and white surfaces with ink-blue actions, paired with layered blue-navy surfaces and sky-blue actions in dark mode. Colorful violet, blue, emerald, amber, and rose tone surfaces share readable foregrounds and borders. Shared shadcn/ui semantic tokens and system fonts keep the family coordinated. Count badges remain neutral metadata; category tones provide opt-in emphasis without changing the warm-light or navy page background. In your site CSS:

```css
@import "@chirag127/oriz-theme/globals.css";
@import "@chirag127/oriz-theme/shell.css";
```

The theme supplies tokens and shared presentation, not renderer source discovery. For Tailwind sites,
add the source entry for each renderer you use:

```css
/* React sites */
@import "@chirag127/oriz-react/sources.css";
/* Astro sites */
@import "@chirag127/oriz-astro/sources.css";
```

Each source entry registers files inside its owning package and imports dependency source entries by
package name, so it does not rely on adjacent package directories or a flat `node_modules` layout.
Both renderer entries include the core, search and UI sources. Direct primitive consumers can import
`@chirag127/oriz-ui/sources.css`; direct core consumers can import `@chirag127/oriz-core/sources.css`.
Importing theme CSS alone does not require or scan React, Astro, or any renderer package. Its Tailwind,
`tw-animate-css` and `shadcn` consumer peers remain optional; theme development declares those build tools
explicitly. Static HTML consumers use the prebuilt `static.css` below without those tools.

## Opt-In Tone Surfaces

Use `violet`, `blue`, `emerald`, `amber`, or `rose` accents through the public custom-property triplets:
`--tone-{name}-surface`, `--tone-{name}-foreground`, and `--tone-{name}-border`. They inherit the current
light/dark theme and are available in both stylesheet exports. Ordinary cards, the page background, and
the primary brand color do not change when these tokens are present.

```css
.topic-panel {
  background-color: var(--tone-violet-surface);
  color: var(--tone-violet-foreground);
  border: 1px solid var(--tone-violet-border);
}

.topic-panel a:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 3px;
}
```

Keep each foreground on its matching surface: all five pairs meet 4.5:1 text contrast in both themes.
Tone borders meet 3:1 against their paired surface and the shared background, card, popover, muted, secondary,
and accent surfaces; the shared `--ring` meets 3:1 against every tone surface. These guarantees apply to
opaque, unmodified colors; recheck contrast after adding opacity, gradients, or other backgrounds.
Include a visible label or other non-color cue—tone alone must not communicate status, category, or
selection. Shared renderer presentation lives in `@chirag127/oriz-theme/shell.css`; these tokens can also be consumed
directly without Tailwind utility aliases. The triplets ship automatically in the generated `static.css`
from `globals.css`, not from a separately maintained static palette.

## Static HTML and Hugo

`@chirag127/oriz-theme/static.css` is the browser-ready, opt-in foundation for sites without Tailwind.
It is generated from `src/static.css`, which imports the canonical `globals.css`; no second palette is maintained.
It contains native element styles and the small `oriz-page`, `oriz-grid`, `oriz-card`, `oriz-skip` and
`oriz-reading` class set, not the shell components or a Tailwind utility catalogue.

`.oriz-reading` uses browser-relative `1rem` text with a comfortable `1.75` line-height, without changing the browser's root font size.

Build in this package with `pnpm build`, or from the kit root with `pnpm --dir subs/oriz-theme build`. Run `pnpm test` for palette and static-output checks; `pnpm pack` builds and tests before packaging. The generated asset is
`subs/oriz-theme/dist/static.css`. An approved static-site synchronization step copies that file byte-for-byte
to the site's served assets (for example `assets/oriz-theme.css`); record its SHA-256 and refresh the whole file
when the kit changes. Never edit the vendor copy or copy tokens into another stylesheet.

```html
<html class="oriz-static">
  <head><link rel="stylesheet" href="/assets/oriz-theme.css"></head>
</html>
```

Place your site-specific stylesheet after it. Use your actual base-path-aware asset URL, not a cross-checkout path
or a CDN. Bundlers may instead import `@chirag127/oriz-theme/static.css`. Do not import both static.css and
globals.css. No browser package resolution or runtime compiler is required.

Light is the default; add `dark` to the root class list for dark mode. Existing theme controls can toggle that
class; native controls inherit the same `color-scheme`. The stylesheet does not add JavaScript, persist choices,
or override an existing theme controller. Sites wanting system-theme selection must implement that choice in
their own existing controller. `.oriz-static` scopes the native presentation rules; theme tokens/base styles
are the same global contract as globals.css. Navigation remains ghost, rectangular and nonsticky. Labels, skip
link targets, landmarks, and accessible names are still the page author's responsibility.
