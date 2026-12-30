# @chirag127/oriz-ads

Google AdSense for Next.js sites built with static export. It ships three React client components:

- `AdsProvider` holds the global off switch and loads the AdSense script.
- `AdSlot` is a lazy, labelled ad area with a reserved height.
- `AdsToggle` lets a visitor turn ads off on this device, for the settings page.

This is an inactive legacy AdSense adapter, not authorization to activate advertising. Ads require affirmative, current advertising permission from an explicit consent controller; the site flag alone never grants permission.

## When the script loads

`adsbygoogle.js` is never part of the static HTML. `AdsProvider` adds it in the browser only when all of these hold:

1. The site switch is exactly `"true"` or `"1"` (for example `NEXT_PUBLIC_ADS_ENABLED=true`).
2. A publisher ID (`ca-pub-...`) is set.
3. The visitor has not turned ads off on this device (localStorage key `oriz_ads_off`).
4. An explicit `consent` source, structurally compatible with oriz-consent's `snapshot()` and `subscribe()`, reports `decided: true` and `choices.advertising: true` at the supplied `consentRevision`. The consent controller owns expiry and saved-date validation. Missing, malformed, expired, future-dated or legacy choices must produce an undecided snapshot, never permission. Only `routeClass="public"` permits loading; sensitive and children surfaces deny it.
5. The connection is not Data Saver, 2G or slow 2G.
6. The browser has been idle after page load, or the visitor has interacted (pointer, key, touch, scroll or wheel).

With `autoAds` on (the default), the script loads at step 6 so AdSense Auto ads can place themselves. With `autoAds`
off, it loads only when an `AdSlot` comes within 200px of the viewport.

## Install

```bash
pnpm add @chirag127/oriz-ads
```

React 19 is a peer dependency. The package ships built JavaScript, so you do not need `transpilePackages`. Add the
package to Tailwind v4 sources in `globals.css`:

```css
@source "../node_modules/@chirag127/oriz-ads/dist";
```

## Usage

Root layout:

```tsx
import { AdsProvider, adsInitScript } from '@chirag127/oriz-ads';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Optional: hides reserved slots before first paint when ads are off on this device. */}
        <script dangerouslySetInnerHTML={{ __html: adsInitScript }} />
      </head>
      <body>
        <AdsProvider enabled={false} client={undefined} consent={undefined} consentRevision={1} routeClass="public">
          {children}
        </AdsProvider>
      </body>
    </html>
  );
}
```

A page, below the main content:

```tsx
import { AdSlot } from '@chirag127/oriz-ads';

<main>...tool and help text...</main>
<AdSlot slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_INPAGE ?? ''} />
```

The settings page:

```tsx
import { AdsToggle } from '@chirag127/oriz-ads';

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

- Only the legacy Google AdSense adapter is supported; no alternative provider is selected here.
- Withdrawal, global off and mount cleanup remove pending owned scripts when no eligible owner remains, cancel only locally owned queued requests, and hide local slots. Already executed provider runtime and consumed requests cannot be undone.
- Multiple mounts share one publisher script without cancelling another eligible mount. Conflicting publisher IDs fail closed for the page view. Existing unrelated scripts are never adopted or removed. Script errors and abandoned pending loads are terminal for the document: removing a script cannot guarantee execution was aborted, so regrant cannot insert another script in that document. New owned queue requests wait for the owned script's load event and current permission.
- The device choice lives in this browser only. It does not sync between devices.
- The Network Information API (`navigator.connection`) is missing in Safari and Firefox. There, ads are not blocked on
  slow connections.
- Do not put a slot above a tool or above the main content.

## Lower-level API

The framework-free helpers from 0.1.0 are still exported: `isTruthyFlag`, `adGate`, `shouldShowAds`,
`isSlowConnection`, `loadAdsenseScript`, `adsenseScriptUrl` and `lazyLoadAdSlot`. The package also exports
`onIdleOrInteraction`, `readAdsOff`, `setAdsOff`, `subscribeAdsState`, `switchAdsOff` and `useAds`.

Direct callers retain the same gate-input object for `loadAdsenseScript(input, document)` and call
`releaseAdsenseScript(input, document)` on teardown. Permission remains subscribed after insertion.
After withdrawal and regrant, direct callers may explicitly reuse an already loaded runtime, but an abandoned pending load requires a new document. Lazy slots and React providers manage their own scheduling and release automatically. Preferences, storage events, fallback choices and connection checks use the supplied document's window; omitted documents retain browser-default behavior.

## Consumer migration

Pass an oriz-consent-compatible controller as `consent`, its configured current `consentRevision`, and an explicit `routeClass` to the provider and lower-level gates. Start and manage the controller in the host. Remove legacy `adsOptOut` objects, storage/event bridges and `allowBeforeChoice`; none grants permission. `readConsentAdsOptOut` is removed. `loadAdsenseScript` now takes the complete gate input rather than a publisher string and returns `null` when denied. Keep site enablement off unless separately authorized. Auto ads remains supported through `autoAds`; no new manual-placement system is introduced.
