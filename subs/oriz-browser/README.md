# @chirag127/oriz-browser

Framework-free browser helpers extracted from the shell client: theme selection and prepaint initialization, menu behavior, palette filtering, and ads/analytics configuration helpers. No React dependency or renderer installation is required.

```ts
import { initShellMenus, themeInitScript } from '@chirag127/oriz-browser';
```

Inline `themeInitScript` in the document head before first paint, subject to your site's CSP. It uses the stored `theme` preference or system preference, sets the root `dark` class and color scheme, and updates existing theme-color metadata. Light is `#f7f5f0`; dark is `#111820`, matching `@chirag127/oriz-theme`. Put theme-color meta elements before the script if they should update at prepaint.

Call `initShellMenus(document)` after the relevant DOM exists and retain its returned cleanup function for teardown. It uses Oriz renderer data attributes but does not render a header. Import theme CSS separately. Run DOM helpers in the browser, not during server rendering.

From this package directory, run `pnpm build`, `pnpm typecheck`, and `pnpm test`. `pnpm pack` builds `dist/client.js` and `dist/client.d.ts` before packaging. Tools are declared locally; tests use happy-dom without a renderer package.
