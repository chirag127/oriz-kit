'use client';

import * as React from 'react';
import type { LinkComponent } from '../link.js';
import type { Crumb } from '../nav.js';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '../ui/breadcrumb.js';

export interface SiteBreadcrumbsProps {
  items: readonly Crumb[];
  linkComponent?: LinkComponent;
  className?: string;
}

/** Accessible breadcrumb trail built on shadcn/ui Breadcrumb. */
export function SiteBreadcrumbs({ items, linkComponent: Link = 'a', className }: SiteBreadcrumbsProps) {
  if (items.length === 0) return null;

  return (
    <Breadcrumb aria-label="Breadcrumb" className={className}>
      <BreadcrumbList>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          const key = `${item.href ?? ''}:${item.title}:${index}`;
          return (
            <React.Fragment key={key}>
              {index > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {isLast || !item.href ? (
                  <BreadcrumbPage>{item.title}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={item.href}>{item.title}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
