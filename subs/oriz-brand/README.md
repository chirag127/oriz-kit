# @chirag127/oriz-brand

Oriz identity, legal links, category navigation, footer defaults, and site metadata. Generic applications can use `@chirag127/oriz-core` without these brand defaults.

```ts
import { orizFooter, orizSite, ORIZ_HOME_URL } from '@chirag127/oriz-brand';
```

Uses framework-free navigation types from `@chirag127/oriz-core`, not React. Review exported legal paths and metadata before using them on another site.

Run `pnpm build` and `pnpm typecheck` from this package. In the workspace, build core first so its public declarations are available. `pnpm pack` builds `dist/index.js` and `dist/index.d.ts`. pnpm packing converts the workspace dependency to a published version; do not copy a workspace manifest directly into a standalone installation. No package-local test suite is provided.
