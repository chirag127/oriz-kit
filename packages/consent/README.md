# @chirag127/consent

Consent banner and analytics gate for React and Next.js App Router (static export). Zero runtime dependencies.

- Cloudflare Web Analytics: cookieless, rendered in static HTML whenever `cloudflareToken` is set.
- Google Analytics 4: Consent Mode v2 starts denied, then updates on accept; `gtag.js` loads only after consent.
- Microsoft Clarity: loads only after consent, then receives `consentv2`. Revoking consent calls `clarity('consent', false)` and clears its cookies.
- PostHog: loads from the official PostHog CDN (`array.js`) only after consent, with no `posthog-js` dependency. Revoking consent calls `opt_out_capturing` and clears `ph_` cookies.
- Global Privacy Control (`navigator.globalPrivacyControl`) counts as "reject".

The storage key (`oriz_consent_v1`) and event (`oriz:consent`) are unchanged from earlier versions, so stored visitor choices stay valid.

## Install

```bash
pnpm add @chirag127/consent
```

Add `@source` to your Tailwind v4 CSS so the banner's default shadcn/ui utility classes are scanned:

```css
@source "../node_modules/@chirag127/consent/dist";
```

## Next.js App Router usage

Render `Analytics` and `ConsentBanner` in your root layout, and put `ConsentSettingsButton` in your footer.

```tsx
import { Analytics, ConsentBanner, ConsentSettingsButton } from '@chirag127/consent';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <Analytics
          cloudflareToken={process.env.NEXT_PUBLIC_CF_BEACON_TOKEN}
          ga4Id={process.env.NEXT_PUBLIC_GA4_ID}
          clarityId={process.env.NEXT_PUBLIC_CLARITY_ID}
          posthog={
            process.env.NEXT_PUBLIC_POSTHOG_KEY && process.env.NEXT_PUBLIC_POSTHOG_HOST
              ? { key: process.env.NEXT_PUBLIC_POSTHOG_KEY, host: process.env.NEXT_PUBLIC_POSTHOG_HOST }
              : undefined
          }
        />
      </head>
      <body>
        {children}
        <footer>
          <ConsentSettingsButton />
        </footer>
        <ConsentBanner privacyHref="/legal/privacy/" />
      </body>
    </html>
  );
}
```

## Hook

Use `useConsent()` in any client component to read the stored choice or trigger actions:

```tsx
'use client';

import { useConsent } from '@chirag127/consent';

export function AdGuard({ children }: { children: React.ReactNode }) {
  const { choice, ready } = useConsent();
  if (!ready || choice?.adsOptOut) return null;
  return <>{children}</>;
}
```

## Framework-free helpers

`readConsent`, `writeConsent`, `createConsentChoice`, `onConsentChange`, `applyConsent`, `saveConsent`, `acceptConsent`, `rejectConsent`, `openConsentSettings`, and `initConsentBanner` have no React dependency and work in plain browser scripts too.

## Limits

- Stored choices expire after 180 days (`CONSENT_MAX_AGE_DAYS`).
- When browser storage is blocked, the choice still applies for the current page view in memory.
- GA4, Clarity and PostHog scripts are never rendered into static HTML; they are injected only in the browser after an "accept" choice.
