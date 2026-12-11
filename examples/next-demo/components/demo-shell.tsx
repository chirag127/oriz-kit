'use client';

import { ConsentBar, ConsentSettingsButton } from '@chirag127/consent';
import { type Crumb, type SiteNav, SiteShell } from '@chirag127/layout';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const nav: SiteNav = {
  label: 'Demo',
  items: [{ title: 'Home', href: '/' }],
  groups: [
    {
      title: 'Guides',
      items: [{ title: 'Getting started', href: '/guide/' }],
    },
  ],
};

function crumbs(pathname: string): Crumb[] {
  return pathname.startsWith('/guide') ? [{ title: 'Home', href: '/' }, { title: 'Getting started' }] : [];
}

export function DemoShell({ children }: { readonly children: ReactNode }) {
  const pathname = usePathname() ?? '/';
  return (
    <SiteShell
      brand={{ name: 'Oriz kit demo', href: '/' }}
      nav={nav}
      currentPath={pathname}
      linkComponent={Link}
      breadcrumbs={crumbs(pathname)}
      search={false}
      footer={{
        brandName: 'Oriz',
        tagline: 'Free browser tools that keep files on your device.',
        bottom: <ConsentSettingsButton />,
      }}
    >
      {/* In the page flow under the header, so it never covers content. */}
      <ConsentBar privacyHref="/guide/" />
      {children}
    </SiteShell>
  );
}
