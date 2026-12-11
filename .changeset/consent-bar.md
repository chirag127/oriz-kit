---
'@chirag127/consent': minor
---

Replace the fixed consent card with an in-flow `ConsentBar` (0.3.0): one line of text and one row of 44 px buttons, placed under the header so it never covers content. Add `consentInitScript` for `<head>`: before paint it marks `<html data-consent="unset">` only when no valid choice is stored and Global Privacy Control is off, and the bar's CSS shows it only then, so nothing shifts after hydration. After Accept or Reject it never shows again unless "Privacy choices" reopens it. `needed={false}` renders nothing when no consent-gated tool is configured. The default privacy link is `/privacy/`. `ConsentBanner` is now an alias of `ConsentBar`.
