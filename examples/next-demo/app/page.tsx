import { AdSlot } from '@chirag127/ads';
import { breadcrumbListJsonLd, buildMetadata, JsonLd, softwareApplicationJsonLd } from '@chirag127/seo';
import { DemoFrame } from '@/components/demo-frame';
import { site } from '@/lib/site';

export const metadata = buildMetadata({
  site,
  page: {
    title: 'oriz-kit demo',
    description: 'Demo page for the @chirag127 layout, seo and ads packages.',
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
        This page renders the site shell, SEO metadata, the Cloudflare beacon and an ad slot.
      </p>
      <AdSlot slot="2222222222" />
    </DemoFrame>
  );
}
