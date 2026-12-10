'use client';

import { ChevronRight } from 'lucide-react';
import { cn } from '../lib/utils.js';
import type { LinkComponent } from '../link.js';
import { groupOpenStates, isActiveHref, type NavItem, type SiteNav } from '../nav.js';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible.js';

export interface SidebarNavProps {
  nav: SiteNav;
  /** Current page pathname used to mark the active link and open its group. */
  currentPath?: string;
  /** Small visible heading above the list (for example "oriz.in" in the phone drawer). */
  heading?: string;
  /** Called after any link is clicked (the shell uses it to close the phone drawer). */
  onNavigate?: () => void;
  linkComponent?: LinkComponent;
  className?: string;
}

const LINK_CLASS =
  'flex h-8 w-full items-center gap-2 rounded-md px-2 text-sm text-sidebar-foreground/80 outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring [&>svg]:size-4 [&>svg]:shrink-0';

function NavList({
  items,
  currentPath,
  onNavigate,
  linkComponent: Link,
  className,
}: {
  items: readonly NavItem[];
  currentPath: string;
  onNavigate?: () => void;
  linkComponent: LinkComponent;
  className?: string;
}) {
  return (
    <ul className={cn('flex flex-col gap-0.5', className)}>
      {items.map((item) => {
        const active = isActiveHref(item.href, currentPath);
        return (
          <li key={`${item.href}:${item.title}`}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              onClick={onNavigate}
              className={cn(LINK_CLASS, active && 'bg-sidebar-accent font-medium text-sidebar-accent-foreground')}
            >
              {item.icon}
              <span className="truncate">{item.title}</span>
              {item.badge !== undefined && (
                <span className="ml-auto text-xs tabular-nums text-sidebar-foreground/70">{item.badge}</span>
              )}
            </Link>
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
  linkComponent = 'a',
  className,
}: SidebarNavProps) {
  const items = nav.items ?? [];
  const groups = nav.groups ?? [];
  const bottomItems = nav.bottomItems ?? [];
  const openStates = groupOpenStates(groups, currentPath);

  return (
    <nav aria-label={nav.label ?? 'App'} className={cn('flex flex-col gap-2 p-2', className)}>
      {heading && <p className="px-2 pt-1 text-xs font-medium text-sidebar-foreground/70">{heading}</p>}

      {items.length > 0 && (
        <NavList items={items} currentPath={currentPath} onNavigate={onNavigate} linkComponent={linkComponent} />
      )}

      {groups.map((group, index) => {
        const groupItems = group.hub ? [...group.items, group.hub] : group.items;
        return (
          <Collapsible key={group.title} defaultOpen={openStates[index] ?? false} className="group/collapsible">
            <CollapsibleTrigger className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm font-medium text-sidebar-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring [&>svg]:size-4 [&>svg]:shrink-0">
              {group.icon}
              <span className="truncate">{group.title}</span>
              <ChevronRight
                className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
                aria-hidden="true"
              />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <NavList
                items={groupItems}
                currentPath={currentPath}
                onNavigate={onNavigate}
                linkComponent={linkComponent}
                className="mt-0.5 ml-3.5 border-l border-sidebar-border pl-2"
              />
            </CollapsibleContent>
          </Collapsible>
        );
      })}

      {bottomItems.length > 0 && (
        <NavList
          items={bottomItems}
          currentPath={currentPath}
          onNavigate={onNavigate}
          linkComponent={linkComponent}
          className="border-t border-sidebar-border pt-2"
        />
      )}
    </nav>
  );
}
