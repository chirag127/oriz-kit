import { breadcrumbListJsonLd, buildMetadata, JsonLd, softwareApplicationJsonLd } from '@chirag127/oriz-seo';
import { DemoFrame } from '@/components/demo-frame';
import { site } from '@/lib/site';

export const metadata = buildMetadata({
  site,
  page: {
    title: 'oriz-kit demo',
    description: 'Demo page for @chirag127/oriz-layout and @chirag127/oriz-seo.',
    path: '',
  },
});

export default function HomePage() {
  return (
    <DemoFrame>
      <JsonLd
        data={[
          breadcrumbListJsonLd([{ name: 'Home', url: '/' }], site.url),
          softwareApplicationJsonLd({ name: 'oriz-kit demo', description: 'Demo page.', url: site.url }),
        ]}
      />
      <h1 className="text-3xl font-semibold tracking-tight">oriz-kit demo</h1>
      <p className="mt-4 text-muted-foreground">
        This page renders the site shell and SEO metadata. Optional analytics and ads are inactive;
        enabling them requires explicit, valid provider configuration in the consuming application.
      </p>
    </DemoFrame>
  );
}
