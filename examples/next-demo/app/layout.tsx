import { AdsProvider, adsInitScript } from '@chirag127/ads';
import { Analytics, ConsentBanner } from '@chirag127/consent';
import { themeInitScript } from '@chirag127/layout';
import { buildMetadata } from '@chirag127/seo';
import type { ReactNode } from 'react';
import { DemoShell } from '@/components/demo-shell';
import { DEMO_IDS, site } from '@/lib/site';
import './globals.css';

export const metadata = buildMetadata({ site });

const INIT_SCRIPT = `${themeInitScript};${adsInitScript}`;

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: small init script prevents theme and ad flash */}
        <script dangerouslySetInnerHTML={{ __html: INIT_SCRIPT }} />
        <Analytics cloudflareToken={DEMO_IDS.cloudflareToken} ga4Id={DEMO_IDS.ga4Id} clarityId={DEMO_IDS.clarityId} />
      </head>
      <body>
        <AdsProvider enabled client={DEMO_IDS.adsenseClient}>
          <DemoShell>{children}</DemoShell>
        </AdsProvider>
        <ConsentBanner privacyHref="/guide/" />
      </body>
    </html>
  );
}
