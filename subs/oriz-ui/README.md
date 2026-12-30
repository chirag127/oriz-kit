# @chirag127/oriz-ui

Reusable Oriz React primitives. Install the declared React, React DOM, and Lucide React peers in the consuming application.

```tsx
import { Button } from '@chirag127/oriz-ui/button';
```

For Tailwind v4, import `@chirag127/oriz-theme/globals.css` and `@chirag127/oriz-ui/sources.css` in your stylesheet. The theme is consumed separately. The source entry scans this package's compiled `dist` using a package-relative path, without sibling checkout assumptions. Oriz renderer source entries already include UI registration.

See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for notices covering adapted third-party code shipped in this package. The declared dependencies and peer dependencies are separate from copied or adapted code and retain their own licenses.

From this package directory, run `pnpm build`, `pnpm typecheck`, and `pnpm test` (package-local tests when present). `pnpm pack` builds before packaging. The root, primitive subpaths, utility and hook entries resolve into shipped `dist`; `sources.css` ships alongside it. Build tools and development peer versions are declared locally.
