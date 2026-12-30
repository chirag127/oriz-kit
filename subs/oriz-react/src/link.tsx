// Link helpers for the React shell parts. A site can pass its router link (Next.js: `import Link from 'next/link'`)
// as `linkComponent`; it is used for root-relative links only. Other links, and every link by default, are a plain <a>.
import type { ComponentType, ReactNode } from 'react';
import { join } from '@chirag127/oriz-core/classes';
import { isCurrentPath, isInternalHref, type NavItem } from '@chirag127/oriz-core';

/** Props the shell passes to a link component. next/link accepts them. */
export interface OrizLinkProps {
  href: string;
  className?: string;
  'aria-current'?: 'page';
  children?: ReactNode;
}

/** A router link such as next/link. */
export type OrizLinkComponent = ComponentType<OrizLinkProps>;

export function ShellLink({ as: Link, href, ...rest }: OrizLinkProps & { as?: OrizLinkComponent }) {
  if (Link && isInternalHref(href)) return <Link href={href} {...rest} />;
  return <a href={href} {...rest} />;
}

export interface NavItemClasses {
  item: string;
  current: string;
  childList: string;
}

/** <li> items with optional child items. Same markup as src/astro/NavItems.astro. */
export function navItems(
  items: readonly (NavItem & { children?: readonly NavItem[] })[],
  current: string | undefined,
  cls: NavItemClasses,
  Link?: OrizLinkComponent,
) {
  const one = (i: NavItem) => {
    const on = isCurrentPath(i.href, current);
    return (
      <ShellLink
        as={Link}
        href={i.href}
        aria-current={on ? 'page' : undefined}
        className={join(cls.item, on && cls.current)}
      >
        {i.label}
      </ShellLink>
    );
  };
  return items.map((i) => (
    <li key={i.href}>
      {one(i)}
      {i.children && i.children.length > 0 && (
        <ul className={cls.childList}>
          {i.children.map((k) => (
            <li key={k.href}>{one(k)}</li>
          ))}
        </ul>
      )}
    </li>
  ));
}
