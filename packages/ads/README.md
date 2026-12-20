# @chirag127/ads

Google AdSense for Next.js sites built with static export. It ships three React client components:

- `AdsProvider` holds the global off switch and loads the AdSense script.
- `AdSlot` is a lazy, labelled ad area with a reserved height.
- `AdsToggle` lets a visitor turn ads off on this device, for the settings page.

Ads are on by default once the site switch is on. A visitor can turn them off.

## When the script loads

`adsbygoogle.js` is never part of the static HTML. `AdsProvider` adds it in the browser only when all of these hold:

1. The site switch is exactly `"true"` or `"1"` (for example `NEXT_PUBLIC_ADS_ENABLED=true`).
2. A publisher ID (`ca-pub-...`) is set.
3. The visitor has not turned ads off on this device (localStorage key `oriz_ads_off`).
4. The saved consent choice does not ask for no ads. The package reads the `oriz_consent_v1` key and listens for the
   `oriz:consent` event. The kit no longer ships a consent banner, so a site must write that choice itself.
5. The connection is not Data Saver, 2G or slow 2G.
6. The browser has been idle after page load, or the visitor has interacted (pointer, key, touch, scroll or wheel).

With `autoAds` on (the default), the script loads at step 6 so AdSense Auto ads can place themselves. With `autoAds`
off, it loads only when an `AdSlot` comes within 200px of the viewport.

## Install

```bash
pnpm add @chirag127/ads
```

React 19 is a peer dependency. The package ships built JavaScript, so you do not need `transpilePackages`. Add the
package to Tailwind v4 sources in `globals.css`:

```css
@source "../node_modules/@chirag127/ads/dist";
```

## Usage

Root layout:

```tsx
import { AdsProvider, adsInitScript } from '@chirag127/ads';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Optional: hides reserved slots before first paint when ads are off on this device. */}
        <script dangerouslySetInnerHTML={{ __html: adsInitScript }} />
      </head>
      <body>
        <AdsProvider enabled={process.env.NEXT_PUBLIC_ADS_ENABLED} client={process.env.NEXT_PUBLIC_ADSENSE_CLIENT}>
          {children}
        </AdsProvider>
      </body>
    </html>
  );
}
```

A page, below the main content:

```tsx
import { AdSlot } from '@chirag127/ads';

<main>...tool and help text...</main>
<AdSlot slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_INPAGE ?? ''} />
```

The settings page:

```tsx
import { AdsToggle } from '@chirag127/ads';

<AdsToggle />
```

## AdSlot behavior

- The root element has `data-oriz-ad-slot` and `data-pagefind-ignore="all"`.
- It reserves `minHeight` (default 280px) in the static HTML, so filling it does not shift the page.
- It shows a small "Advertisement" label.
- It renders nothing when the site switch is off, when no publisher ID is set, or outside an `AdsProvider`.
- It is hidden when ads are off on this device.
- It adds the `<ins class="adsbygoogle">` unit only after idle or interaction, and only when it is near the viewport.

## Limits

- Only Google AdSense is supported.
- The device choice lives in this browser only. It does not sync between devices.
- The Network Information API (`navigator.connection`) is missing in Safari and Firefox. There, ads are not blocked on
  slow connections.
- Do not put a slot above a tool or above the main content.

## Lower-level API

The framework-free helpers from 0.1.0 are still exported: `isTruthyFlag`, `adGate`, `shouldShowAds`,
`isSlowConnection`, `loadAdsenseScript`, `adsenseScriptUrl` and `lazyLoadAdSlot`. The package also exports
`onIdleOrInteraction`, `readAdsOff`, `setAdsOff`, `readConsentAdsOptOut`, `subscribeAdsState` and `useAds`.
