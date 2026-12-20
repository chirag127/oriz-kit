---
'@chirag127/oriz-shell': major
---

Remove the consent banner and GA4 (owner decision 2026-12-20). `ConsentBanner.astro` and its export are gone, and `BaseLayout` no longer renders a banner. `Analytics.astro` loads only the Cloudflare Web Analytics beacon from `PUBLIC_CF_BEACON`; it sets no cookies, so it needs no consent step. PostHog and GA4 are removed, with the client helpers `CONSENT_EVENT`, `CONSENT_OPEN_EVENT`, `buildConsent`, `readConsent`, `analyticsConsentAllows`, `consentBannerNeeded`, `posthogConfigured`, `posthogScriptUrl` and `POSTHOG_DEFAULT_HOST`. The `@chirag127/consent` package is removed from the kit; sites that vendored its tarball keep their copy.
