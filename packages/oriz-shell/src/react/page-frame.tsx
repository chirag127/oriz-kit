// React twin of src/astro/PageFrame.astro (the <body> part): skip link, header, optional sidebar, main with an
// optional right "On this page" column, footer. Put it inside <body className={shellClasses.frame.body}>.
import type { ReactNode } from 'react';
import { frame as c } from '../shell/classes.js';
import type { FooterProps, SidebarProps, TocItem } from '../shell/model.js';
import { OrizHeader, type OrizHeaderProps } from './header.js';
import { OrizFooter, OrizSidebar, OrizToc } from './parts.js';

export interface OrizPageFrameProps {
  header: OrizHeaderProps;
  sidebar?: SidebarProps;
  toc?: readonly TocItem[];
  tocTitle?: string;
  /** Extra right-column content under the TOC. */
  aside?: ReactNode;
  /** Content above the page, inside main (for example breadcrumbs). */
  beforeContent?: ReactNode;
  footer: FooterProps;
  /** Current path, passed to the header and the sidebar (Next.js: usePathname()). */
  currentPath?: string;
  children: ReactNode;
}

export function OrizPageFrame(props: OrizPageFrameProps) {
  const { header, sidebar, toc = [], tocTitle, aside, beforeContent, footer, currentPath, children } = props;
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
        sidebar={hasSidebar ? sidebar : header.sidebar}
      />
      <div className={c.row}>
        {hasSidebar && <OrizSidebar {...sidebar} currentPath={currentPath ?? sidebar?.currentPath} />}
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
      <OrizFooter {...footer} />
    </>
  );
}
