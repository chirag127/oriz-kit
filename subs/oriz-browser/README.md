# @chirag127/oriz-browser

Framework-free browser helpers extracted from the shell client: theme selection and prepaint initialization, menu behavior, palette filtering, and ads/analytics configuration helpers. No React dependency or renderer installation is required.

```ts
import { initShellMenus, themeInitScript } from '@chirag127/oriz-browser';
```

Inline `themeInitScript` in the document head before first paint, subject to your site's CSP. It uses the stored `theme` preference, sets the root `dark` class and color scheme, and updates existing theme-color metadata. Missing, invalid, or inaccessible storage defaults to Light without writing a preference; only an explicit System choice follows the system preference. Light is `#f7f5f0`; dark is `#111820`, matching `@chirag127/oriz-theme`. Put theme-color meta elements before the script if they should update at prepaint.

Call `initShellMenus(document)` after the relevant DOM exists and retain its returned cleanup function for teardown. It uses Oriz renderer data attributes but does not render a header. Import theme CSS separately. Run DOM helpers in the browser, not during server rendering.

Use `applyTheme(root, choice, systemDark)` to apply same-tab settings changes after import, reset, or selection. It dispatches `oriz-theme-change` on the document with the choice as event detail, synchronizing shell buttons and subsequent OS changes without writing storage. Header selections and cross-tab updates emit the same event. Settings controls may listen to it to reflect the current page choice, including choices that could not be saved.

From this package directory, run `pnpm build`, `pnpm typecheck`, and `pnpm test`. `pnpm pack` builds `dist/client.js` and `dist/client.d.ts` before packaging. Tools are declared locally; tests use happy-dom without a renderer package.
