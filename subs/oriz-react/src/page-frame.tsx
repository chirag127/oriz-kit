// React twin of src/astro/PageFrame.astro (the <body> part): skip link, header, optional sidebar, main with an
// optional right "On this page" column, footer. Put it inside <body className={shellClasses.frame.body}>.
import type { ReactNode } from 'react';
import { frame as c } from '@chirag127/oriz-core/classes';
import type { SidebarProps, TocItem } from '@chirag127/oriz-core';
import { OrizHeader, type OrizHeaderProps } from './header.js';
import type { OrizLinkComponent } from './link.js';
import { OrizFooter, type OrizFooterProps, OrizSidebar, OrizToc } from './parts.js';

export interface OrizPageFrameProps {
  header: OrizHeaderProps;
  sidebar?: SidebarProps;
  toc?: readonly TocItem[];
  tocTitle?: string;
  /** Extra right-column content under the TOC. */
  aside?: ReactNode;
  /** Content above the page, inside main (for example breadcrumbs). */
  beforeContent?: ReactNode;
  footer: OrizFooterProps;
  /** Current path, passed to the header and the sidebar (Next.js: usePathname()). */
  currentPath?: string;
  /** URL prefix the site is served under (for example "/shop"), added to `currentPath` unless it starts with it. */
  pathPrefix?: string;
  /** Router link for root-relative links in the header, sidebar and footer (Next.js: next/link). Default: <a>. */
  linkComponent?: OrizLinkComponent;
  children: ReactNode;
}

export function OrizPageFrame(props: OrizPageFrameProps) {
  const {
    header,
    sidebar,
    toc = [],
    tocTitle,
    aside,
    beforeContent,
    footer,
    currentPath,
    pathPrefix,
    linkComponent,
    children,
  } = props;
  const hasSidebar = sidebar !== undefined && ((sidebar.items?.length ?? 0) > 0 || (sidebar.groups?.length ?? 0) > 0);
  const hasAside = toc.length > 0 || aside !== undefined;
  return (
    <>
      <a className={c.skip} href="#main">
        Skip to main content
      </a>
      <OrizHeader
        {...header}
        currentPath={currentPath ?? header.currentPath}
        pathPrefix={pathPrefix ?? header.pathPrefix}
        linkComponent={linkComponent ?? header.linkComponent}
        sidebar={hasSidebar ? sidebar : header.sidebar}
      />
      <div className={c.row}>
        {hasSidebar && (
          <OrizSidebar
            {...sidebar}
            currentPath={currentPath ?? sidebar?.currentPath}
            pathPrefix={pathPrefix ?? sidebar?.pathPrefix}
            linkComponent={linkComponent}
          />
        )}
        <main id="main" tabIndex={-1} className={c.main}>
          {beforeContent}
          <div data-oriz-frame-grid="" className={hasAside ? c.withToc : c.inner}>
            <div data-oriz-frame-content="" className={c.content}>
              {children}
            </div>
            {hasAside && (
              <aside aria-label="Page tools" className={c.tocColumn}>
                <OrizToc items={toc} title={tocTitle} />
                {aside}
              </aside>
            )}
          </div>
        </main>
      </div>
      <OrizFooter {...footer} linkComponent={linkComponent} />
    </>
  );
}
