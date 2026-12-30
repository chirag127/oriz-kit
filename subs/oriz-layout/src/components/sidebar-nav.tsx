'use client';

import { ChevronRight } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { cn } from '../lib/utils.js';
import type { LinkComponent } from '../link.js';
import { groupOpenStates, isActiveHref, type NavItem, type SiteNav } from '../nav.js';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible.js';
import { LabelTooltip } from './label-tooltip.js';

export interface SidebarNavProps {
  nav: SiteNav;
  /** Current page pathname used to mark the active link and open its group. */
  currentPath?: string;
  /** Small visible heading above the list (for example "oriz.in" in the phone drawer). */
  heading?: string;
  /** Called after any link is clicked (the shell uses it to close the phone drawer). */
  onNavigate?: () => void;
  /**
   * Icon rail mode. `true` hides the labels visually (they stay the accessible names), hides group items, and shows
   * each label as a tooltip on the right. `false` is the full list with the tooltip wiring kept but disabled.
   * Leave it undefined where the nav never collapses (the phone drawer) to skip the tooltips entirely.
   */
  collapsed?: boolean;
  linkComponent?: LinkComponent;
  className?: string;
}

const ITEM_CLASS =
  'flex h-8 w-full items-center gap-2 rounded-md px-2 text-sm outline-none transition-colors duration-150 ease-out hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:bg-sidebar-accent focus-visible:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring motion-reduce:transition-none [&>svg]:size-4 [&>svg]:shrink-0';

/** The item's icon, or its first letter when it has none so the collapsed rail never shows an empty button. */
function ItemIcon({ icon, title, rail }: { icon?: ReactNode; title: string; rail: boolean }) {
  if (icon) return <>{icon}</>;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-4 shrink-0 items-center justify-center text-xs font-semibold uppercase',
        rail ? 'inline-flex' : 'hidden',
      )}
    >
      {title.trim().charAt(0)}
    </span>
  );
}

function RailTooltip({
  wired,
  rail,
  label,
  children,
}: {
  wired: boolean;
  rail: boolean;
  label: string;
  children: ReactElement;
}) {
  if (!wired) return children;
  return (
    <LabelTooltip label={label} side="right" delay={0} disabled={!rail}>
      {children}
    </LabelTooltip>
  );
}

function NavList({
  items,
  currentPath,
  onNavigate,
  linkComponent: Link,
  wired,
  rail,
  className,
}: {
  items: readonly NavItem[];
  currentPath: string;
  onNavigate?: () => void;
  linkComponent: LinkComponent;
  wired: boolean;
  rail: boolean;
  className?: string;
}) {
  return (
    <ul className={cn('flex flex-col gap-0.5', className)}>
      {items.map((item) => {
        const active = isActiveHref(item.href, currentPath);
        return (
          <li key={`${item.href}:${item.title}`}>
            <RailTooltip wired={wired} rail={rail} label={item.title}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                onClick={onNavigate}
                className={cn(
                  ITEM_CLASS,
                  'text-sidebar-foreground/80',
                  rail && 'justify-center px-0',
                  active && 'bg-sidebar-accent font-medium text-sidebar-accent-foreground',
                )}
              >
                <ItemIcon icon={item.icon} title={item.title} rail={rail} />
                <span className={rail ? 'sr-only' : 'truncate'}>{item.title}</span>
                {item.badge !== undefined && (
                  <span className={cn('ml-auto text-xs tabular-nums text-sidebar-foreground/70', rail && 'hidden')}>
                    {item.badge}
                  </span>
                )}
              </Link>
            </RailTooltip>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The current app's local navigation: standalone links, sidebar-02 style collapsible groups and bottom links.
 * Plain markup with no position styles, so it scrolls with the page in the sidebar and in the phone drawer.
 */
export function SidebarNav({
  nav,
  currentPath = '/',
  heading,
  onNavigate,
  collapsed,
  linkComponent = 'a',
  className,
}: SidebarNavProps) {
  const items = nav.items ?? [];
  const groups = nav.groups ?? [];
  const bottomItems = nav.bottomItems ?? [];
  const openStates = groupOpenStates(groups, currentPath);
  const wired = collapsed !== undefined;
  const rail = collapsed === true;
  const listProps = { currentPath, onNavigate, linkComponent, wired, rail };

  return (
    <nav aria-label={nav.label ?? 'App'} className={cn('flex flex-col gap-2 p-2', className)}>
      {heading && (
        <p className={cn('px-2 pt-1 text-xs font-medium text-sidebar-foreground/70', rail && 'sr-only')}>{heading}</p>
      )}

      {items.length > 0 && <NavList items={items} {...listProps} />}

      {groups.map((group, index) => {
        const groupItems = group.hub ? [...group.items, group.hub] : group.items;
        return (
          <Collapsible key={group.title} defaultOpen={openStates[index] ?? false} className="group/collapsible">
            <RailTooltip wired={wired} rail={rail} label={group.title}>
              <CollapsibleTrigger
                className={cn(
                  ITEM_CLASS,
                  'text-left font-medium text-sidebar-foreground',
                  rail && 'justify-center px-0',
                )}
              >
                <ItemIcon icon={group.icon} title={group.title} rail={rail} />
                <span className={rail ? 'sr-only' : 'truncate'}>{group.title}</span>
                <ChevronRight
                  className={cn(
                    'ml-auto transition-transform duration-200 ease-out group-data-[state=open]/collapsible:rotate-90 motion-reduce:transition-none',
                    rail && 'hidden',
                  )}
                  aria-hidden="true"
                />
              </CollapsibleTrigger>
            </RailTooltip>
            <CollapsibleContent className={cn(rail && 'hidden')}>
              <NavList
                items={groupItems}
                {...listProps}
                className="mt-0.5 ml-3.5 border-l border-sidebar-border pl-2"
              />
            </CollapsibleContent>
          </Collapsible>
        );
      })}

      {bottomItems.length > 0 && (
        <NavList items={bottomItems} {...listProps} className="border-t border-sidebar-border pt-2" />
      )}
    </nav>
  );
}
