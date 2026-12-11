---
title: Overview
description: How the GitHub JSON data API works.
---
Each dataset is a JSON file committed to a public GitHub repo by a scheduled GitHub Action.

Fetch it over HTTPS from `raw.githubusercontent.com` or jsDelivr:

```js
const res = await fetch('https://cdn.jsdelivr.net/gh/chirag127/<repo>@main/data/<name>.json');
const data = await res.json();
```

- No API key. No rate limit beyond the CDN's.
- Files are versioned by git commit, so you can pin a commit hash.
