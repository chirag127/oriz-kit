// @vitest-environment ssr-dom
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import reactRenderer from '@astrojs/react/server.js';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import CommandPalette from '../dist/command-palette.js';
import GuideLayout from '../src/GuideLayout.astro';

it('searches the site index configured on a guide and displays its result', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'oriz-guide-search-'));
  await writeFile(join(dir, 'package.json'), '{"type":"module"}');
  await writeFile(join(dir, 'pagefind.js'), `
    export async function search(query) {
      globalThis.__orizSearchObserved();
      return { results: query === 'credit card' ? [{ data: async () => ({
        url: '/banking/cards/', meta: { title: 'Choosing a credit card' }
      }) }] : [] };
    }
  `);
  const container = await AstroContainer.create();
  container.addServerRenderer({ name: '@astrojs/react', renderer: reactRenderer });
  container.addClientRenderer({ name: '@astrojs/react', entrypoint: '@astrojs/react/client.js' });
  const html = await container.renderToString(GuideLayout, {
    props: {
      title: 'Banking', description: 'Guides', siteName: 'Banking', siteUrl: 'https://example.invalid',
      name: 'Banking', homeHref: '/banking/', blurb: 'Banking guides',
      search: { bundlePath: pathToFileURL(dir).href, placeholder: 'Search banking guides' },
    },
    request: new Request('https://example.invalid/banking/'),
  });
  // Parse inertly: the container HTML also contains Astro scripts, which this test does not load.
  const template = document.createElement('template');
  template.innerHTML = html;
  const island = template.content.querySelector('astro-island')!;
  document.body.append(template.content.querySelector<HTMLElement>('[data-oriz-palette-open]')!);
  // The test fixture produces only Astro's plain-object, array and primitive tuples.
  type Tuple = [0, string | number | boolean | null | Record<string, Tuple>] | [1, Tuple[]];
  const serialized: Record<string, Tuple> = JSON.parse(island.getAttribute('props')!);
  const revive = ([type, value]: Tuple): unknown => type === 1
    ? value.map(revive)
    : value !== null && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).map(([key, tuple]) => [key, revive(tuple)]))
      : value;
  const props = Object.fromEntries(Object.entries(serialized).map(([key, tuple]) => [key, revive(tuple)]));
  const mount = document.createElement('div');
  document.body.append(mount);
  const root = createRoot(mount);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  try {
    await act(async () => { root.render(createElement(CommandPalette, props as Parameters<typeof CommandPalette>[0])); });
    await act(async () => { document.querySelector<HTMLElement>('[data-oriz-palette-open]')!.click(); });
    const input = document.querySelector<HTMLInputElement>('[role="combobox"]')!;
    expect(input.placeholder).toBe('Search banking guides');
    // The package targets ES2022, whose Promise types do not include withResolvers.
    const searched = new Promise<void>((resolve) => vi.stubGlobal('__orizSearchObserved', resolve));
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'credit card');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { await searched; });
    expect(document.querySelector('[role="option"]')?.textContent).toContain('Choosing a credit card');
  } finally {
    await act(async () => { root.unmount(); });
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    await rm(dir, { recursive: true, force: true });
  }
});
