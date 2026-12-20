// Checks the static export of examples/next-demo (out/): SEO head tags, robots.txt, sitemap.xml, llms.txt,
// the Cloudflare beacon, no tracker or ad script tags, no consent banner, ad slot markers, and the
// per-page JavaScript budget (gzip, 220 KB, decision f1).
// Usage: node scripts/check-demo.ts [--base=/]
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  budgetFailures,
  DEFAULT_BUDGET_KB,
  findHtmlFiles,
  formatReport,
  kb,
  measureBudget,
  parseAttributes,
} from './check-budget.ts';

const out = resolve(import.meta.dirname, '..', 'examples', 'next-demo', 'out');
const baseArg = process.argv.find((arg) => arg.startsWith('--base='));
const base = baseArg ? baseArg.slice('--base='.length) : '/';
const failures: string[] = [];

function expect(condition: boolean, message: string): void {
  if (!condition) failures.push(message);
}

function read(path: string): string {
  const full = join(out, path);
  if (!existsSync(full)) {
    failures.push(`missing file: ${path}`);
    return '';
  }
  return readFileSync(full, 'utf8');
}

function tags(html: string, name: string): Map<string, string>[] {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map((match) => parseAttributes(match[0]));
}

if (!existsSync(out)) {
  console.error(`demo check FAILED: ${out} not found. Run \`pnpm build\` first.`);
  process.exit(1);
}

// SEO head on the home page.
const html = read('index.html');
expect(/<title>[^<]*\S[^<]*<\/title>/i.test(html), 'index.html: <title> missing or empty');
expect(
  tags(html, 'meta').some((meta) => meta.get('name') === 'description' && (meta.get('content') ?? '').trim() !== ''),
  'index.html: meta description missing or empty',
);
expect(
  tags(html, 'link').some(
    (link) => link.get('rel')?.split(/\s+/).includes('canonical') && /^https:\/\//.test(link.get('href') ?? ''),
  ),
  'index.html: absolute https canonical link missing',
);
const jsonLd = [...html.matchAll(/<script\b[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)];
expect(jsonLd.length >= 1, 'index.html: no application/ld+json block');
for (const [index, block] of jsonLd.entries()) {
  try {
    JSON.parse(block[1] ?? '');
  } catch {
    failures.push(`index.html: JSON-LD block ${index + 1} is not valid JSON`);
  }
}

// Crawl and AI files.
const robots = read('robots.txt');
expect(robots.trim() !== '', 'robots.txt is empty');
const sitemap = read('sitemap.xml');
expect(/<(?:urlset|sitemapindex)\b/.test(sitemap), 'sitemap.xml has no <urlset> or <sitemapindex>');
const llms = read('llms.txt');
expect(llms.startsWith('# '), 'llms.txt must start with an H1 ("# Name")');

// Analytics and ads gates.
expect(html.includes('static.cloudflareinsights.com/beacon.min.js'), 'index.html: Cloudflare beacon missing');
// No consent or cookie banner (owner decision 2026-12-20): only the cookieless beacon runs.
expect(!/data-oriz-consent|data-consent=/i.test(html), 'index.html: consent or cookie banner markup found');

// Gated code may mention these hosts as strings; only a real tag that loads them is a failure.
const gated = /googletagmanager\.com|clarity\.ms|posthog|adsbygoogle|googlesyndication\.com/i;
const pages = findHtmlFiles(out);
let adSlots = 0;
for (const file of pages) {
  const page = file.slice(out.length + 1).replaceAll('\\', '/');
  const text = readFileSync(file, 'utf8');
  adSlots += (text.match(/\sdata-oriz-ad-slot(?=[\s=>/])/gi) ?? []).length;
  for (const script of tags(text, 'script')) {
    const src = script.get('src') ?? '';
    if (gated.test(src)) failures.push(`${page}: <script src="${src}"> loads a tracker or ad script`);
  }
  for (const link of tags(text, 'link')) {
    const rel = link.get('rel') ?? '';
    const href = link.get('href') ?? '';
    if (/preload|prefetch|preconnect|dns-prefetch/i.test(rel) && gated.test(href)) {
      failures.push(`${page}: <link rel="${rel}" href="${href}"> fetches a tracker or ad host`);
    }
  }
}
expect(adSlots > 0, 'no data-oriz-ad-slot markers in any page');

// JavaScript budget per page.
const report = measureBudget(out, { budgetKb: DEFAULT_BUDGET_KB, base });
failures.push(...budgetFailures(report));

if (failures.length > 0) {
  console.error(formatReport(report));
  console.error(`demo check FAILED (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(formatReport(report));
console.log(
  `demo check OK: SEO head, robots.txt, sitemap.xml, llms.txt, beacon, no trackers, no consent banner, ` +
    `${adSlots} ad slots; ${pages.length} pages; JS max ${kb(report.maxBytes)} KB of ${kb(report.budgetBytes)} KB`,
);
