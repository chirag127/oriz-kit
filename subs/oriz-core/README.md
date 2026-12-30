# @chirag127/oriz-core

Framework-free navigation models, path helpers, and shared presentation classes for Oriz renderers. No React or Astro runtime dependency.

```ts
import { headerModel, withPathPrefix } from '@chirag127/oriz-core';
import { cardGridClass } from '@chirag127/oriz-core/classes';
```

For Tailwind v4, import `@chirag127/oriz-theme/globals.css`, `@chirag127/oriz-theme/shell.css`, and `@chirag127/oriz-core/sources.css` in your application stylesheet. The source entry scans this package's compiled `dist` files without assuming sibling packages or a flat installation layout. Renderer source entries already include core registration.

From this package directory, run `pnpm build`, `pnpm typecheck`, and `pnpm test`. `pnpm pack` builds JavaScript and declarations before packaging. Public entries resolve into the shipped `dist`; sources are also included. Development tools are declared locally.
