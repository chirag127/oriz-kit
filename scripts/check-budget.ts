// Sums the gzip size (level 9) of the JavaScript each HTML page in a static export loads.
// Counted per page, deduplicated: <script src>, <link rel=modulepreload>, <link rel=preload as=script>
// and inline scripts (JSON and other non-JS script types are skipped). External URLs are not counted.
// Usage: node scripts/check-budget.ts <outDir> [--budget-kb=220] [--base=/]
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export const DEFAULT_BUDGET_KB = 220;

export interface PageJs {
  /** Page path relative to the output folder, with forward slashes. */
  page: string;
  gzipBytes: number;
  files: number;
  inlineScripts: number;
  /** Local script URLs that point at files that do not exist. */
  missing: string[];
}

export interface BudgetReport {
  pages: PageJs[];
  budgetBytes: number;
  maxBytes: number;
  overBudget: PageJs[];
  missing: { page: string; url: string }[];
}

const JS_TYPES = new Set(['', 'module', 'text/javascript', 'application/javascript', 'application/ecmascript']);
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function decodeEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Parses the attributes of one opening tag such as `<script src="/a.js" async>`. Names are lower-cased. */
export function parseAttributes(tag: string): Map<string, string> {
  const attributes = new Map<string, string>();
  const inner = tag.replace(/^<[a-zA-Z][\w-]*/, '').replace(/\/?>$/, '');
  for (const match of inner.matchAll(ATTRIBUTE)) {
    const name = match[1];
    if (!name) continue;
    attributes.set(name.toLowerCase(), decodeEntities(match[2] ?? match[3] ?? match[4] ?? ''));
  }
  return attributes;
}

/** Lists every `.html` file under `dir`, sorted. */
export function findHtmlFiles(dir: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files.push(...findHtmlFiles(full));
    else if (name.endsWith('.html')) files.push(full);
  }
  return files.sort();
}

function isExternal(url: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(url) || /^(?:data|blob|javascript):/i.test(url);
}

function resolveLocal(url: string, pageFile: string, outDir: string, base: string): string {
  const path = decodeURIComponent(url.split(/[?#]/)[0] ?? '');
  if (!path.startsWith('/')) return join(dirname(pageFile), path);
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return join(outDir, path.startsWith(prefix) ? path.slice(prefix.length) : path.slice(1));
}

/** Script URLs a page loads: `<script src>`, `<link rel=modulepreload>` and `<link rel=preload as=script>`. */
export function scriptUrls(html: string): string[] {
  const urls: string[] = [];
  for (const match of html.matchAll(/<script\b[^>]*>/gi)) {
    const src = parseAttributes(match[0]).get('src');
    if (src) urls.push(src);
  }
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attributes = parseAttributes(match[0]);
    const rel = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/);
    const href = attributes.get('href');
    if (!href) continue;
    if (
      rel.includes('modulepreload') ||
      (rel.includes('preload') && attributes.get('as')?.toLowerCase() === 'script')
    ) {
      urls.push(href);
    }
  }
  return urls;
}

/** Bodies of inline JavaScript `<script>` tags (no `src`, JavaScript type only). */
export function inlineScripts(html: string): string[] {
  const bodies: string[] = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attributes = parseAttributes(`<script${match[1] ?? ''}>`);
    if (attributes.has('src')) continue;
    if (!JS_TYPES.has((attributes.get('type') ?? '').trim().toLowerCase())) continue;
    const body = match[2] ?? '';
    if (body.trim() !== '') bodies.push(body);
  }
  return bodies;
}

export function measureBudget(outDir: string, options: { budgetKb?: number; base?: string } = {}): BudgetReport {
  const root = resolve(outDir);
  const base = options.base ?? '/';
  const budgetBytes = Math.round((options.budgetKb ?? DEFAULT_BUDGET_KB) * 1024);
  const gzipCache = new Map<string, number>();
  const gzipFile = (file: string): number => {
    let size = gzipCache.get(file);
    if (size === undefined) {
      size = gzipSync(readFileSync(file), { level: 9 }).length;
      gzipCache.set(file, size);
    }
    return size;
  };

  const pages: PageJs[] = [];
  for (const pageFile of findHtmlFiles(root)) {
    const html = readFileSync(pageFile, 'utf8');
    const page: PageJs = {
      page: relative(root, pageFile).split(sep).join('/'),
      gzipBytes: 0,
      files: 0,
      inlineScripts: 0,
      missing: [],
    };
    const seenFiles = new Set<string>();
    for (const url of scriptUrls(html)) {
      if (isExternal(url)) continue;
      const file = resolveLocal(url, pageFile, root, base);
      if (seenFiles.has(file)) continue;
      seenFiles.add(file);
      if (!existsSync(file) || !statSync(file).isFile()) {
        page.missing.push(url);
        continue;
      }
      page.gzipBytes += gzipFile(file);
      page.files += 1;
    }
    const seenInline = new Set<string>();
    for (const body of inlineScripts(html)) {
      const hash = createHash('sha256').update(body).digest('hex');
      if (seenInline.has(hash)) continue;
      seenInline.add(hash);
      page.gzipBytes += gzipSync(body, { level: 9 }).length;
      page.inlineScripts += 1;
    }
    pages.push(page);
  }

  return {
    pages,
    budgetBytes,
    maxBytes: pages.reduce((max, page) => Math.max(max, page.gzipBytes), 0),
    overBudget: pages.filter((page) => page.gzipBytes > budgetBytes),
    missing: pages.flatMap((page) => page.missing.map((url) => ({ page: page.page, url }))),
  };
}

/** Kilobytes with one decimal, without a trailing `.0` (220 KB, 88.3 KB). */
export const kb = (bytes: number): string => (bytes / 1024).toFixed(1).replace(/\.0$/, '');

export function formatReport(report: BudgetReport): string {
  const lines = [`JS per page (gzip -9), budget ${kb(report.budgetBytes)} KB`, '  KB       files  inline  page'];
  for (const page of report.pages) {
    const flag = page.gzipBytes > report.budgetBytes ? '  OVER' : '';
    lines.push(
      `  ${kb(page.gzipBytes).padEnd(8)} ${String(page.files).padEnd(6)} ${String(page.inlineScripts).padEnd(7)} ${page.page}${flag}`,
    );
  }
  for (const { page, url } of report.missing) lines.push(`  missing script file: ${url} (in ${page})`);
  return lines.join('\n');
}

/** Problems that should fail a build. Empty when the output is within budget. */
export function budgetFailures(report: BudgetReport): string[] {
  const failures: string[] = [];
  if (report.pages.length === 0) failures.push('no .html pages found; the budget check is not measuring anything');
  for (const page of report.overBudget) {
    failures.push(`${page.page}: JS ${kb(page.gzipBytes)} KB is over the ${kb(report.budgetBytes)} KB budget`);
  }
  for (const { page, url } of report.missing) failures.push(`${page}: script file missing for ${url}`);
  return failures;
}

export function runCli(argv: string[]): number {
  const outDir = argv.find((arg) => !arg.startsWith('--'));
  const budgetArg = argv.find((arg) => arg.startsWith('--budget-kb='));
  const baseArg = argv.find((arg) => arg.startsWith('--base='));
  const budgetKb = budgetArg ? Number(budgetArg.slice('--budget-kb='.length)) : DEFAULT_BUDGET_KB;
  if (!outDir || !Number.isFinite(budgetKb) || budgetKb <= 0) {
    console.error('usage: node scripts/check-budget.ts <outDir> [--budget-kb=220] [--base=/]');
    return 1;
  }
  if (!existsSync(outDir) || !statSync(outDir).isDirectory()) {
    console.error(`budget check FAILED: output folder not found: ${outDir}`);
    return 1;
  }
  const report = measureBudget(outDir, { budgetKb, base: baseArg ? baseArg.slice('--base='.length) : '/' });
  console.log(formatReport(report));
  const failures = budgetFailures(report);
  if (failures.length > 0) {
    console.error(`budget check FAILED (${failures.length}):`);
    for (const failure of failures) console.error(`- ${failure}`);
    return 1;
  }
  console.log(
    `budget OK: ${report.pages.length} pages; JS max ${kb(report.maxBytes)} KB of ${kb(report.budgetBytes)} KB`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runCli(process.argv.slice(2));
}
