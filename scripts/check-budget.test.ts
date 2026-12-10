import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { budgetFailures, measureBudget, runCli } from './check-budget.ts';

const gz = (text: string): number => gzipSync(text, { level: 9 }).length;
const js = (): string => `console.log(${JSON.stringify(randomBytes(2048).toString('hex'))});\n`;

let dir = '';
const a = js();
const b = js();
const c = js();
const inline = 'self.__next_f=self.__next_f||[];self.__next_f.push([0]);';

function write(path: string, content: string): void {
  const full = join(dir, path);
  mkdirSync(join(full, '..'), { recursive: true });
  writeFileSync(full, content);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'check-budget-'));
  write('_next/a.js', a);
  write('_next/b.js', b);
  write('_next/c.js', c);
  write(
    'index.html',
    [
      '<html><head>',
      '<link rel="modulepreload" href="/_next/b.js">',
      '<link rel="preload" as="script" href="/_next/c.js?v=1&amp;x=2">',
      '<link rel="preload" as="style" href="/_next/a.css">',
      '<script src="/_next/a.js" async></script>',
      '<script src="https://static.cloudflareinsights.com/beacon.min.js" defer></script>',
      '<script type="application/ld+json">{"@type":"WebSite"}</script>',
      '</head><body>',
      `<script>${inline}</script>`,
      `<script>${inline}</script>`,
      '<script src="/_next/a.js"></script>',
      '</body></html>',
    ].join('\n'),
  );
  write('docs/page.html', '<script src="../_next/a.js"></script>');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('measureBudget', () => {
  it('sums gzip sizes of scripts, preloads and inline scripts once per page', () => {
    const report = measureBudget(dir);
    const index = report.pages.find((page) => page.page === 'index.html');
    expect(index).toMatchObject({ files: 3, inlineScripts: 1, missing: [] });
    expect(index?.gzipBytes).toBe(gz(a) + gz(b) + gz(c) + gz(inline));
    const docs = report.pages.find((page) => page.page === 'docs/page.html');
    expect(docs?.gzipBytes).toBe(gz(a));
    expect(report.maxBytes).toBe(index?.gzipBytes);
    expect(budgetFailures(report)).toEqual([]);
  });

  it('strips the base path from absolute URLs', () => {
    write('sub/index.html', '<script src="/demo/_next/a.js"></script>');
    const page = measureBudget(dir, { base: '/demo/' }).pages.find((p) => p.page === 'sub/index.html');
    expect(page).toMatchObject({ files: 1, gzipBytes: gz(a), missing: [] });
  });

  it('reports missing script files and pages over budget', () => {
    write('broken.html', '<script src="/_next/gone.js"></script>');
    const report = measureBudget(dir, { budgetKb: 1 });
    expect(report.missing).toEqual([{ page: 'broken.html', url: '/_next/gone.js' }]);
    expect(report.overBudget.map((page) => page.page)).toEqual(['docs/page.html', 'index.html']);
    expect(budgetFailures(report)).toHaveLength(3);
  });
});

describe('runCli', () => {
  it('exits 0 within budget and 1 over budget', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(runCli([dir])).toBe(0);
    expect(log.mock.calls.at(-1)?.[0]).toMatch(/^budget OK: 2 pages; JS max [\d.]+ KB of 220 KB$/);
    expect(runCli([dir, '--budget-kb=1'])).toBe(1);
    expect(runCli([join(dir, 'nope')])).toBe(1);
    log.mockRestore();
    error.mockRestore();
  });
});
