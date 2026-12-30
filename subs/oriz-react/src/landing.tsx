// Server-safe landing parts. Routing follows the other shell parts.
import { ArrowRightIcon, ExternalLinkIcon } from 'lucide-react';
import { card, join, landing as l, sectionHeading as h, statPanel as s, taskPanel as t, taskLinkClass } from '@chirag127/oriz-core/classes';
import {
  isExternalHref,
  type LandingHeroProps,
  type LandingLinkItem,
  type SectionHeadingProps,
  type StatPanelProps,
  type TaskPanelProps,
} from './model.js';
import { type OrizLinkComponent, ShellLink } from './link.js';

type WithLink = { linkComponent?: OrizLinkComponent };

function LandingLink({ item, className, linkComponent }: { item: LandingLinkItem; className: string } & WithLink) {
  const ext = isExternalHref(item.href, item.external);
  const body = <>
    {item.label}
    {ext && <ExternalLinkIcon className={l.externalIcon} aria-hidden="true" />}
    {ext && <span className={card.srOnly}>(opens in a new tab)</span>}
    {item.arrow && <span aria-hidden="true">{item.arrow === 'down' ? '↓' : '→'}</span>}
  </>;
  return ext
    ? <a href={item.href} className={className} target="_blank" rel="noopener noreferrer">{body}</a>
    : <ShellLink as={linkComponent} href={item.href} className={className}>{body}</ShellLink>;
}

export type OrizStatPanelProps = StatPanelProps & WithLink;

export function OrizStatPanel({ label, eyebrow, stats, description, link, linkComponent }: OrizStatPanelProps) {
  return <aside className={s.root} aria-label={label}>
    {eyebrow && <p className={l.eyebrow}>{eyebrow}</p>}
    <dl className={s.list}>
      {stats.map((stat) => <div key={stat.label} className={s.stat}><dt className={s.label}>{stat.label}</dt><dd className={s.value}>{stat.value}</dd></div>)}
    </dl>
    {description && <p className={s.description}>{description}</p>}
    {link && <LandingLink item={link} className={s.link} linkComponent={linkComponent} />}
  </aside>;
}

export type OrizTaskPanelProps = TaskPanelProps & WithLink;

export function OrizTaskPanel({ label, items, link, linkComponent }: OrizTaskPanelProps) {
  if (items.length === 0) return null;
  return <nav className={t.root} aria-label={label}>
    <h2 className={t.title}>{label}</h2>
    <ul className={t.list}>
      {items.map(({ title, description, href, icon: Icon, tone, external }) => {
        const ext = isExternalHref(href, external);
        const body = <>
          {Icon && <span className={t.icon} aria-hidden="true"><Icon /></span>}
          <span className={t.body}>
            <span className={t.itemTitle}>{title}</span>
            <span className={t.description}>{description}</span>
            {ext && <span className={card.srOnly}>(opens in a new tab)</span>}
          </span>
          {ext ? <ExternalLinkIcon className={t.arrow} aria-hidden="true" /> : <ArrowRightIcon className={t.arrow} aria-hidden="true" />}
        </>;
        return <li key={href}>{ext
          ? <a href={href} className={taskLinkClass(tone)} target="_blank" rel="noopener noreferrer">{body}</a>
          : <ShellLink as={linkComponent} href={href} className={taskLinkClass(tone)}>{body}</ShellLink>}
        </li>;
      })}
    </ul>
    {link && <LandingLink item={link} className={t.footer} linkComponent={linkComponent} />}
  </nav>;
}

export type OrizLandingHeroProps = LandingHeroProps & WithLink;

export function OrizLandingHero({ variant, titleId, title, titleAccent, eyebrow, description, actions = [], tasks, summary, linkComponent }: OrizLandingHeroProps) {
  const hasTasks = tasks !== undefined && tasks.items.length > 0;
  return <section className={join(l.hero, (hasTasks || summary) && l.heroWithSummary, variant === 'directory' && l.directory)} aria-labelledby={titleId}>
    <div className={l.copy}>
      {eyebrow && <p className={l.eyebrow}>{eyebrow}</p>}
      <h1 id={titleId} className={l.title}>{title}{titleAccent && <> <span className={l.titleAccent}>{titleAccent}</span></>}</h1>
      {description && <p className={l.description}>{description}</p>}
      {actions.length > 0 && <div className={l.actions}>{actions.map((action) => <LandingLink key={action.href} item={action} className={join(l.action, action.variant === 'secondary' ? l.secondary : l.primary)} linkComponent={linkComponent} />)}</div>}
    </div>
    {(hasTasks || summary) && <div className={l.panels}>
      {hasTasks && <OrizTaskPanel {...tasks} linkComponent={linkComponent} />}
      {summary && <OrizStatPanel {...summary} linkComponent={linkComponent} />}
    </div>}
  </section>;
}

export type OrizSectionHeadingProps = SectionHeadingProps & WithLink;

export function OrizSectionHeading({ id, title, eyebrow, description, link, linkComponent }: OrizSectionHeadingProps) {
  return <div className={h.root}>
    <div className={h.copy}>
      {eyebrow && <p className={l.eyebrow}>{eyebrow}</p>}
      <h2 id={id} className={h.title}>{title}</h2>
    </div>
    {description && <p className={h.description}>{description}</p>}
    {link && <LandingLink item={link} className={l.textLink} linkComponent={linkComponent} />}
  </div>;
}
