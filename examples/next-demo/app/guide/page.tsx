import { buildMetadata } from '@chirag127/oriz-seo';
import { DemoFrame } from '@/components/demo-frame';
import { site } from '@/lib/site';

export const metadata = buildMetadata({
  site,
  page: { title: 'Getting started', description: 'How the demo uses the oriz-kit packages.', path: 'guide' },
});

export default function GuidePage() {
  return (
    <DemoFrame>
      <h1 className="text-3xl font-semibold tracking-tight">Getting started</h1>
      <p className="mt-4 text-muted-foreground">
        Install a package from the @chirag127 scope, import the theme CSS and wrap pages in SiteShell.
      </p>
    </DemoFrame>
  );
}
