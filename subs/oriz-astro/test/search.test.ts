import reactRenderer from '@astrojs/react/server.js';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import Header from '../src/Header.astro';
import GuideLayout from '../src/GuideLayout.astro';
import PageFrame from '../src/PageFrame.astro';

const header = {
  name: 'Example Library', homeHref: '/library/', currentPath: '/library/manual/',
  nav: [{ label: 'Manual', href: '/library/manual/' }],
};
const frame = {
  title: 'Manual', description: 'Library documentation', siteName: 'Example Library',
  siteUrl: 'https://example.invalid', footer: { name: 'Example Library', blurb: 'Caller-owned footer' },
};

async function render(component: typeof Header | typeof PageFrame | typeof GuideLayout, search?: boolean | { bundlePath?: string; placeholder?: string }) {
  const container = await AstroContainer.create();
  container.addServerRenderer({ name: '@astrojs/react', renderer: reactRenderer });
  container.addClientRenderer({ name: '@astrojs/react', entrypoint: '@astrojs/react/client.js' });
  return container.renderToString(component, {
    props: component === Header
      ? { ...header, search }
      : component === GuideLayout
        ? { ...frame, ...header, blurb: 'Caller-owned footer', search }
        : { ...frame, header: { ...header, search } },
    request: new Request('https://example.invalid/library/manual/'),
  });
}

describe.each([['Header', Header], ['PageFrame', PageFrame], ['GuideLayout', GuideLayout]] as const)('%s search ownership', (_name, component) => {
  it('omits both the opener and the search island when disabled', async () => {
    const html = await render(component, false);
    expect(html).not.toContain('data-oriz-palette-open');
    expect(html).not.toContain('<astro-island');
    expect(html).toContain('Example Library');
    expect(html).toContain('href="/library/manual/"');
  });

  it.each([undefined, true, {}])('keeps the default search island for %s', async (search) => {
    const html = await render(component, search);
    expect(html).toContain('data-oriz-palette-open');
    const island = html.match(/<astro-island\b[^>]*>/)?.[0];
    expect(island).toBeDefined();
    expect(island).toContain('command-palette.js');
    expect(island).toContain('client="idle"');
  });

  it('forwards the site bundle path and placeholder as serializable island props', async () => {
    const search = { bundlePath: '/library/index/pagefind', placeholder: 'Search manuals & guides' };
    const html = await render(component, search);
    expect(html).toContain('data-oriz-palette-open');
    const island = html.match(/<astro-island\b[^>]*>/)?.[0];
    expect(island).toBeDefined();
    const encoded = island!.match(/\bprops="([^"]*)"/)?.[1];
    expect(encoded).toBeDefined();
    const props = JSON.parse(encoded!.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'));
    expect(props.bundlePath).toEqual([0, search.bundlePath]);
    expect(props.placeholder).toEqual([0, search.placeholder]);
    expect(JSON.stringify(props.items)).toContain('/library/manual/');
    expect(island).toContain('client="idle"');
    expect(island).toContain('command-palette.js');
    expect(island).not.toContain('component-url="@chirag127/oriz-search');
  });
});
