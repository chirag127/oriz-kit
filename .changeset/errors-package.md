---
'@chirag127/oriz-errors': minor
---

Add `@chirag127/oriz-errors`: an opt-in browser error reporter that posts sampled errors to a configured Sentry envelope endpoint without loading the Sentry SDK or session replay. Applications remain responsible for consent and excluding sensitive data from reported errors. Network requests disclose connection metadata to the destination.
