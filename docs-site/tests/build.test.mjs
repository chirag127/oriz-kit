import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const pages = ['index', 'api/overview/index', 'api/schema/index', 'api/fetching/index', 'api/versioning/index'];
test('every docs page is built with the shell', () => {
  for (const p of pages) {
    const html = readFileSync(new URL(`../dist/${p}.html`, import.meta.url), 'utf8');
    assert.match(html, /Skip to main content/);
    assert.match(html, /\/legal\/privacy\//);
  }
});
test('PWA manifest and service worker exist', () => {
  assert.ok(existsSync(new URL('../dist/manifest.webmanifest', import.meta.url)));
  assert.ok(existsSync(new URL('../dist/sw.js', import.meta.url)));
});
