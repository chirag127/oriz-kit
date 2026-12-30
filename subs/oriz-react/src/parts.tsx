// React twins of Sidebar.astro, Footer.astro, Toc.astro, LinkCard.astro, CardGrid.astro and Breadcrumbs.astro: same
// HTML and classes. No hooks, so they render on the server and the client. `linkComponent` (for example next/link)
// is used for root-relative links; the default is a plain <a>.
import { ArrowRightIcon, ChevronDownIcon, ChevronRightIcon, ExternalLinkIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  breadcrumbs as b,
  card,
  cardGridClass,
  footer as f,
  join,
  linkCardClass,
  sidebar as s,
  toc as t,
  tocItemClass,
} from '@chirag127/oriz-core/classes';
import {
  type CardGridCols,
  type FooterProps,
  footerColumns,
  isExternalHref,
  type LinkCardItem,
  type NavItem,
  type SidebarItem,
  type SidebarProps,
  sidebarChildren,
  sidebarSections,
  type TocItem,
  withPathPrefix,
} from './model.js';
import { navItems, type OrizLinkComponent, ShellLink } from './link.js';

type WithLink = {
  /** Router link for root-relative links (Next.js: next/link). Default: a plain <a>. */
  linkComponent?: OrizLinkComponent;
};

export type OrizSidebarProps = SidebarProps & WithLink;

export function OrizSidebar(props: OrizSidebarProps) {
  const { label = 'Sidebar', linkComponent } = props;
  const current = props.currentPath === undefined ? undefined : withPathPrefix(props.currentPath, props.pathPrefix);
  const cls = { item: s.item, current: s.itemCurrent, childList: s.childList };
  const items = (list: readonly SidebarItem[]) =>
    navItems(
      list.map((i) => ({ label: i.label, href: i.href, children: sidebarChildren(i, current) })),
      current,
      cls,
      linkComponent,
    );
  return (
    <nav aria-label={label} className={s.root}>
      {sidebarSections(props, current).map((sec, i) =>
        sec.label === undefined ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: sections are static and never reorder.
          <ul key={i} className={s.list}>
            {items(sec.items)}
          </ul>
        ) : sec.collapsible ? (
          <details key={sec.label} className={join(s.group, s.details)} open={sec.open}>
            <summary className={s.summary}>
              {sec.label}
              <ChevronDownIcon className={s.chevron} aria-hidden="true" />
            </summary>
            <ul className={s.groupList}>{items(sec.items)}</ul>
          </details>
        ) : (
          <div key={sec.label} className={s.group}>
            <p data-oriz-sidebar-heading="" className={s.heading}>
              {sec.label}
            </p>
            <ul className={s.groupList}>{items(sec.items)}</ul>
          </div>
        ),
      )}
    </nav>
  );
}

export type OrizFooterProps = FooterProps & WithLink & {
  columns?: readonly { title: string; items: readonly NavItem[] }[];
  bottom?: ReactNode;
  copyright?: ReactNode;
};

export function OrizFooter(props: OrizFooterProps) {
  const { name, blurb, credit = '', sourceHref, license, copyright, linkComponent } = props;
  return (
    <footer className={f.root}>
      <div className={f.grid}>
        <div className={f.about}>
          <p className={f.name}>{name}</p>
          <p className={f.blurb}>{blurb}</p>
        </div>
        {(props.columns ?? footerColumns(props)).map((col) => (
          <nav key={col.title} aria-label={`Footer: ${col.title}`}>
            <p className={f.title}>{col.title}</p>
            <ul className={f.list}>
              {col.items.map((l) => (
                <li key={l.href}>
                  <ShellLink as={linkComponent} className={f.link} href={l.href}>
                    {l.label}
                  </ShellLink>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      {props.bottom !== undefined ? <div className={f.bottom}>{props.bottom}</div> : <p className={f.bottom}>
        {copyright}
        {license && <> {sourceHref ? <a className={f.bottomLink} href={sourceHref}>{license}</a> : license}</>}
        {credit && <> {credit}</>}
      </p>}
    </footer>
  );
}

export function OrizToc({ items, title = 'On this page' }: { items: readonly TocItem[]; title?: string }) {
  if (items.length === 0) return null;
  return (
    <nav aria-label={title} className={t.root}>
      <p className={t.title}>{title}</p>
      <ul className={t.list}>
        {items.map((i) => (
          <li key={i.id}>
            <a href={`#${i.id}`} data-toc={i.id} className={tocItemClass(i.depth)}>
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export type OrizLinkCardProps = LinkCardItem & WithLink;

export function OrizLinkCard({
  title,
  href,
  description,
  badge,
  arrow = false,
  icon: Icon,
  external,
  tone,
  linkComponent,
}: OrizLinkCardProps) {
  const ext = isExternalHref(href, external);
  const body = (
    <>
      {Icon && (
        <span data-oriz-card-icon="" className={card.icon} aria-hidden="true">
          <Icon />
        </span>
      )}
      <span className={card.body}>
        <span className={card.titleRow}>
          <span className={card.title}>{title}</span>
          {badge !== undefined && badge !== '' && (
            <span data-oriz-card-badge="" className={card.badge}>
              {badge}
            </span>
          )}
          {ext && <ExternalLinkIcon className={card.external} aria-hidden="true" />}
          {ext && <span className={card.srOnly}>(opens in a new tab)</span>}
        </span>
        {description && (
          <span data-oriz-card-description="" className={card.description}>
            {description}
          </span>
        )}
      </span>
      {arrow && <ArrowRightIcon className={card.arrow} aria-hidden="true" />}
    </>
  );
  if (ext)
    return (
      <a href={href} className={linkCardClass(tone)} target="_blank" rel="noopener noreferrer">
        {body}
      </a>
    );
  return (
    <ShellLink as={linkComponent} href={href} className={linkCardClass(tone)}>
      {body}
    </ShellLink>
  );
}

export function OrizCardGrid({
  items,
  cols = 3,
  label,
  linkComponent,
}: {
  items: readonly LinkCardItem[];
  cols?: CardGridCols;
  label?: string;
} & WithLink) {
  return (
    <ul className={cardGridClass(cols)} aria-label={label}>
      {items.map((item) => (
        <li key={item.href}>
          <OrizLinkCard {...item} linkComponent={linkComponent} />
        </li>
      ))}
    </ul>
  );
}

/** Breadcrumb trail. The last item is the current page (plain text). Same HTML as Breadcrumbs.astro. */
export function OrizBreadcrumbs({ items, linkComponent }: { items: readonly NavItem[] } & WithLink) {
  return (
    <nav aria-label="Breadcrumb" className={b.root}>
      <ol className={b.list}>
        {items.map((item, index) => (
          <li key={item.href} className={b.item}>
            {index > 0 && <ChevronRightIcon className={b.separator} aria-hidden="true" />}
            {index === items.length - 1 ? (
              <span aria-current="page" className={b.current}>
                {item.label}
              </span>
            ) : (
              <ShellLink as={linkComponent} href={item.href} className={b.link}>
                {item.label}
              </ShellLink>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
