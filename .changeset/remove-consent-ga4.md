---
'@chirag127/oriz-astro': major
'@chirag127/oriz-browser': major
'@chirag127/oriz-consent': minor
'@chirag127/oriz-analytics': minor
---

Separate shared layout from optional consent and analytics. Extracted Astro layouts default analytics to off; the Cloudflare beacon requires an explicit opt-in. The old bundled consent and provider helpers are removed from the browser/layout packages.

Use `@chirag127/oriz-consent` for equal-choice, purpose-specific permission and `@chirag127/oriz-analytics` for separately configured analytics and recording. Missing, invalid, expired or revision-mismatched consent denies activation. Account sign-in does not grant tracking permission. Sensitive, private and children’s routes remain ineligible. Provider configuration and operator eligibility are prerequisites, not proof of live approval or compliance.
