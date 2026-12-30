---
'@chirag127/oriz-seo': minor
---

Provide `@chirag127/oriz-seo` for Next.js 16 App Router static export.

- New `buildMetadata({ site, page })` returns a Next.js `Metadata` object (title template, canonical with a trailing slash, Open Graph, Twitter, robots, icons, manifest).
- New `JsonLd` server component and JSON-LD builders for WebSite (optional SearchAction), WebApplication, FAQPage and HowTo, plus `jsonLdGraph()`.
- New `buildSitemap()` and `buildRobots()` return `MetadataRoute.Sitemap` and `MetadataRoute.Robots`.
- New `createLlmsTxtHandler()` for an `app/llms.txt/route.ts` route.
- Removed the Astro `Seo.astro` component, the `./Seo.astro` export and the `astro` peer dependency. `next` and `react` are now peer dependencies.
- `buildRobotsTxt()` now points to `sitemap.xml` by default, and relative defaults resolve inside the site URL, so folder apps such as `https://oriz.in/pdf/` work.
