// React twins of Sidebar.astro, Footer.astro, Toc.astro, LinkCard.astro and CardGrid.astro: same HTML and classes.
// No hooks, so they render on the server and the client.
import { ArrowRightIcon, ChevronDownIcon } from 'lucide-react';
import { card, cardGridClass, footer as f, join, sidebar as s, toc as t, tocItemClass } from '../shell/classes.js';
import {
  type CardGridCols,
  type FooterProps,
  footerColumns,
  isCurrentPath,
  LEGAL_LINKS,
  type LinkCardItem,
  type NavItem,
  ORIZ_LICENSE,
  ORIZ_SOURCE_URL,
  type SidebarProps,
  sidebarSections,
  type TocItem,
} from '../shell/model.js';

export function OrizSidebar(props: SidebarProps) {
  const { label = 'Sidebar', currentPath } = props;
  const on = (href: string) => isCurrentPath(href, currentPath);
  const items = (list: readonly NavItem[]) =>
    list.map((item) => (
      <li key={item.href}>
        <a
          href={item.href}
          aria-current={on(item.href) ? 'page' : undefined}
          className={join(s.item, on(item.href) && s.itemCurrent)}
        >
          {item.label}
        </a>
      </li>
    ));
  return (
    <nav aria-label={label} className={s.root}>
      {sidebarSections(props, currentPath).map((sec, i) =>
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

export function OrizFooter(props: FooterProps) {
  const { name, blurb, credit = '', sourceHref = ORIZ_SOURCE_URL } = props;
  const year = new Date().getFullYear();
  return (
    <footer className={f.root}>
      <div className={f.grid}>
        <div className={f.about}>
          <p className={f.name}>{name}</p>
          <p className={f.blurb}>{blurb}</p>
        </div>
        {footerColumns(props, LEGAL_LINKS).map((col) => (
          <nav key={col.title} aria-label={`Footer: ${col.title}`}>
            <p className={f.title}>{col.title}</p>
            <ul className={f.list}>
              {col.items.map((l) => (
                <li key={l.href}>
                  <a className={f.link} href={l.href}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p className={f.bottom}>
        © {year} Oriz by Chirag Singhal. Open source under{' '}
        <a className={f.bottomLink} href={sourceHref}>
          {ORIZ_LICENSE}
        </a>
        . {credit}
      </p>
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

export function OrizLinkCard({ title, href, description, badge, arrow = false, icon: Icon }: LinkCardItem) {
  return (
    <a href={href} className={card.link}>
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
        </span>
        {description && (
          <span data-oriz-card-description="" className={card.description}>
            {description}
          </span>
        )}
      </span>
      {arrow && <ArrowRightIcon className={card.arrow} aria-hidden="true" />}
    </a>
  );
}

export function OrizCardGrid({
  items,
  cols = 3,
  label,
}: {
  items: readonly LinkCardItem[];
  cols?: CardGridCols;
  label?: string;
}) {
  return (
    <ul className={cardGridClass(cols)} aria-label={label}>
      {items.map((item) => (
        <li key={item.href}>
          <OrizLinkCard {...item} />
        </li>
      ))}
    </ul>
  );
}
