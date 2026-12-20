import { AdsProvider } from '@chirag127/ads';
import type { ReactNode } from 'react';
import { DemoShell } from '@/components/demo-shell';
import { DEMO_IDS } from '@/lib/site';

// The original demo pages (/ and /guide/): @chirag127/layout SiteShell plus the ads provider.
// /shell/ does not use it; it shows the @chirag127/oriz-shell React parts on their own.
export function DemoFrame({ children }: { readonly children: ReactNode }) {
  return (
    <AdsProvider enabled client={DEMO_IDS.adsenseClient}>
      <DemoShell>{children}</DemoShell>
    </AdsProvider>
  );
}
