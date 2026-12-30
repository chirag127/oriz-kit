import type { ReactNode } from 'react';
import { DemoShell } from '@/components/demo-shell';

// The original demo pages (/ and /guide/): @chirag127/oriz-layout SiteShell.
// /shell/ does not use it; it shows the @chirag127/oriz-react parts on their own.
export function DemoFrame({ children }: { readonly children: ReactNode }) {
  return (
    <DemoShell>{children}</DemoShell>
  );
}
