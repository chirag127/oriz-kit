// React shell parts: `import { OrizHeader, OrizSidebar, ... } from '@chirag127/oriz-shell/react'`.
// Same HTML and classes as the Astro parts. The Ctrl+K palette loads lazily inside OrizHeader; import it directly
// from `@chirag127/oriz-shell/ui/command-palette` only if you need it on its own. Add `@import "@chirag127/oriz-shell/shell.css";` to the site CSS.
export { initShellMenus, themeInitScript } from '../client.js';
export * as shellClasses from '../shell/classes.js';
export * from '../shell/model.js';
export { OrizHeader, type OrizHeaderProps } from './header.js';
export type { OrizLinkComponent, OrizLinkProps } from './link.js';
export { OrizPageFrame, type OrizPageFrameProps } from './page-frame.js';
export {
  OrizBreadcrumbs,
  OrizCardGrid,
  OrizFooter,
  type OrizFooterProps,
  OrizLinkCard,
  type OrizLinkCardProps,
  OrizSidebar,
  type OrizSidebarProps,
  OrizToc,
} from './parts.js';
