import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

test('llms.txt and docs layout exist', () => {
  const t = readFileSync(new URL('../dist/llms.txt', import.meta.url), 'utf8');
  assert.match(t, /File format/);
  const h = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  for (const s of [
    'data-oriz-palette-open',
    'On this page',
    'Previous and next page',
    'Copy page as Markdown',
    'TechArticle',
  ])
    assert.ok(h.includes(s), s);
});
const pages = [
  'index',
  'api/overview/index',
  'api/schema/index',
  'api/fetching/index',
  'api/versioning/index',
  'api/datasets/index',
];
test('every docs page is built with the shell', () => {
  for (const p of pages) {
    const html = readFileSync(new URL(`../dist/${p}.html`, import.meta.url), 'utf8');
    assert.match(html, /Skip to main content/);
    assert.match(html, /\/legal\/privacy\//);
  }
});
test('docs use the one kit search and the kit frame', () => {
  const h = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.equal((h.match(/data-oriz-palette-open/g) ?? []).length, 1);
  assert.ok(!h.includes('Search docs...'));
  assert.ok(h.includes('data-oriz-frame-grid'));
  assert.ok(h.includes('AGPL-3.0-or-later'));
  const shell = readFileSync(new URL('../dist/shell/index.html', import.meta.url), 'utf8');
  for (const s of ['data-oriz-card-badge', 'aria-label="Sidebar"', 'On this page']) assert.ok(shell.includes(s), s);
});
test('PWA manifest and service worker exist', () => {
  assert.ok(existsSync(new URL('../dist/manifest.webmanifest', import.meta.url)));
  assert.ok(existsSync(new URL('../dist/sw.js', import.meta.url)));
});
