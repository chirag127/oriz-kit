import { adsInitScript } from '@chirag127/ads';
import { themeInitScript } from '@chirag127/layout';
import { buildMetadata } from '@chirag127/seo';
import type { ReactNode } from 'react';
import { CF_BEACON_URL, DEMO_IDS, site } from '@/lib/site';
import './globals.css';

export const metadata = buildMetadata({ site });

const INIT_SCRIPT = `${themeInitScript};${adsInitScript}`;

// / and /guide/ wrap themselves in DemoFrame (@chirag127/layout); /shell/ uses the @chirag127/oriz-shell React parts.
export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: small init script prevents theme and ad flash */}
        <script dangerouslySetInnerHTML={{ __html: INIT_SCRIPT }} />
        {/* Cloudflare Web Analytics: anonymous and sets no cookies, so it needs no banner. */}
        <script defer src={CF_BEACON_URL} data-cf-beacon={JSON.stringify({ token: DEMO_IDS.cloudflareToken })} />
      </head>
      <body>{children}</body>
    </html>
  );
}
