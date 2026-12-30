import { themeInitScript } from '@chirag127/oriz-layout';
import { buildMetadata } from '@chirag127/oriz-seo';
import type { ReactNode } from 'react';
import { site } from '@/lib/site';
import './globals.css';

export const metadata = buildMetadata({ site });

const INIT_SCRIPT = themeInitScript;

// / and /guide/ wrap themselves in DemoFrame (@chirag127/oriz-layout); /shell/ uses the @chirag127/oriz-react parts.
export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: local theme initialization prevents theme flash */}
        <script dangerouslySetInnerHTML={{ __html: INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
