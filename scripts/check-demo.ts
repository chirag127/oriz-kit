// Checks the built demo site (examples/demo/dist): SEO tags, consent gate, ads off by default,
// llms.txt, robots.txt, sitemap, and the 100 KB JavaScript budget per page.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const JS_BUDGET_BYTES = 100 * 1024;
const dist = resolve(import.meta.dirname, '..', 'examples', 'demo', 'dist');
const failures: string[] = [];

function read(path: string): string {
  try {
    return readFileSync(join(dist, path), 'utf8');
  } catch {
    failures.push(`missing file: ${path}`);
    return '';
  }
}

function expect(condition: boolean, message: string): void {
  if (!condition) failures.push(message);
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const html = read('index.html');
expect(html.includes('<link rel="canonical" href="https://oriz.in/demo/">'), 'canonical URL missing or wrong');
expect(html.includes('<title>web-kit demo | Oriz</title>'), 'title missing');
expect(html.includes('property="og:image" content="https://oriz.in/og-default.png"'), 'og:image missing');
expect((html.match(/application\/ld\+json/g) ?? []).length === 3, 'expected 3 JSON-LD blocks');
expect(html.includes('"@type":"BreadcrumbList"'), 'BreadcrumbList JSON-LD missing');
expect(html.includes('static.cloudflareinsights.com/beacon.min.js'), 'Cloudflare beacon missing');
expect(
  html.includes("gtag('consent', 'default'") || html.includes('gtag("consent","default"'),
  'GA4 consent default missing',
);
// The gate code is inlined, so the URLs appear as strings; only a real <script src> tag would load them.
const scriptSrc = (host: RegExp): boolean => new RegExp(String.raw`<script[^>]*\ssrc="[^"]*` + host.source).test(html);
expect(!scriptSrc(/googletagmanager\.com/), 'gtag.js must not load before consent');
expect(!scriptSrc(/clarity\.ms/), 'Clarity must not load before consent');
expect(!scriptSrc(/googlesyndication\.com/), 'AdSense script must not load at page load');
expect(!html.includes('1111111111'), 'ad slot with the flag off must render nothing');
expect(html.includes('data-ad-unit="2222222222"'), 'ad slot with the flag on is missing');
expect(html.includes('data-consent-banner'), 'consent banner missing');

const llms = read('llms.txt');
expect(llms.startsWith('# Oriz\n\n> '), 'llms.txt header wrong');
expect(llms.includes('- [Demo](https://oriz.in/demo/): All components.'), 'llms.txt entry wrong');
expect(read('robots.txt').includes('Sitemap: https://oriz.in/demo/sitemap-index.xml'), 'robots.txt sitemap wrong');
expect(read('sitemap-index.xml').includes('<sitemapindex'), 'sitemap index missing');

// Count both emitted .js files and inline scripts (Astro inlines small scripts into the HTML).
let jsBytes = 0;
for (const file of walk(dist)) {
  if (file.endsWith('.js')) jsBytes += statSync(file).size;
}
for (const match of html.matchAll(/<script(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)) {
  jsBytes += Buffer.byteLength(match[1] ?? '', 'utf8');
}
expect(jsBytes > 0, 'no JavaScript counted; the budget check is not measuring anything');
expect(jsBytes <= JS_BUDGET_BYTES, `JavaScript ${jsBytes} bytes is over the ${JS_BUDGET_BYTES} byte budget`);

if (failures.length > 0) {
  console.error(`demo check FAILED (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(
  `demo check OK: SEO, consent gate, ads gate, llms.txt, robots.txt, sitemap; JS ${jsBytes} bytes of ${JS_BUDGET_BYTES}`,
);
