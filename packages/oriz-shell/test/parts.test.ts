// Render tests for the shared shell parts (owner decisions 2026-12-20). The Astro parts render through the
// Astro container API with the React renderer; the React parts render with react-dom/server. Both must produce
// the same HTML structure and classes.
import { readFileSync } from 'node:fs';
import reactRenderer from '@astrojs/react/server.js';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import { FileTextIcon } from 'lucide-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import CardGrid from '../src/astro/CardGrid.astro';
import CategoryGrid from '../src/astro/CategoryGrid.astro';
import Footer from '../src/astro/Footer.astro';
import GuideLayout from '../src/astro/GuideLayout.astro';
import Header from '../src/astro/Header.astro';
import PageFrame from '../src/astro/PageFrame.astro';
import Sidebar from '../src/astro/Sidebar.astro';
import Toc from '../src/astro/Toc.astro';
import { OrizCardGrid, OrizFooter, OrizHeader, OrizSidebar, OrizToc } from '../src/react/index.js';
import { headerModel, LEGAL_LINKS } from '../src/shell/model.js';

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
  container.addServerRenderer({ name: '@astrojs/react', renderer: reactRenderer });
  container.addClientRenderer({ name: '@astrojs/react', entrypoint: '@astrojs/react/client.js' });
});

// biome-ignore lint/suspicious/noExplicitAny: Astro component factories have loose types in tests.
async function astro(component: any, props: Record<string, unknown>, path = '/tools/text/'): Promise<string> {
  return container.renderToString(component, { props, request: new Request(`https://oriz.in${path}`) });
}

function doc(html: string): Document {
  const window = new Window({ url: 'https://oriz.in/' });
  window.document.body.innerHTML = html;
  return window.document as unknown as Document;
}

const KEEP = /^(class|href|id|role|type|open|for|aria-.+|data-oriz-.+|data-theme-choice|data-toc)$/;
const SKIP = new Set(['ASTRO-ISLAND', 'SCRIPT', 'STYLE', 'TEMPLATE', 'LINK']);

/** Tag, kept attributes (classes sorted), own text and children, as one string. */
function shape(el: Element): string {
  if (SKIP.has(el.tagName)) return '';
  const attrs = [...el.attributes]
    .filter((a) => KEEP.test(a.name))
    .map((a) =>
      a.name === 'class' ? `class=${a.value.split(/\s+/).filter(Boolean).sort().join(' ')}` : `${a.name}=${a.value}`,
    )
    .sort();
  const text = [...el.childNodes]
    .filter((n) => n.nodeType === 3)
    .map((n) => n.textContent ?? '')
    .join('')
    .replace(/\s+/g, '');
  const kids = [...el.children].map(shape).filter(Boolean);
  return `<${el.tagName.toLowerCase()} ${attrs.join(' ')}>${text}${kids.join('')}</>`;
}

const firstShape = (html: string, selector: string): string => {
  const el = doc(html).querySelector(selector);
  if (!el) throw new Error(`no ${selector} in output`);
  return shape(el);
};

const classes = (el: Element | null): string[] => (el?.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
const hasBorder = (el: Element): boolean => classes(el).some((c) => /^(border|border-(?!0$)[a-z-]+|outline)$/.test(c));

const NAV = [
  { label: 'Tools', href: '/tools/' },
  { label: 'Text tools', href: '/tools/text/' },
  { label: 'Tools', href: '/tools/all/' },
];
const TOOLS = [
  { label: 'Word counter', href: '/tools/text/word-counter/' },
  { label: 'Text tools', href: '/tools/text/' },
  { label: 'Slug generator', href: '/tools/text/slug/' },
];
const SIDEBAR = {
  items: [{ label: 'Overview', href: '/tools/text/' }],
  groups: [
    { label: 'Counting', items: [{ label: 'Word counter', href: '/tools/text/word-counter/' }] },
    { label: 'Cleaning', collapsible: true, items: [{ label: 'Text cleaner', href: '/tools/text/clean/' }] },
  ],
};
const HEADER = {
  name: 'Oriz Text Tools',
  homeHref: '/tools/text/',
  section: 'Text tools',
  nav: NAV,
  tools: TOOLS,
  sidebar: SIDEBAR,
  searchItems: [{ label: 'Quick start', href: '/docs/#quick-start', group: 'Docs' }],
};

describe('Header (Astro)', () => {
  it('renders nav items as plain ghost buttons: no pill, no border, current page bg-muted', async () => {
    const d = doc(await astro(Header, HEADER));
    const items = [
      ...d.querySelectorAll(
        'header nav[aria-label="Sections"] > ul > li > a, header nav[aria-label="Sections"] > ul > li > details > summary',
      ),
    ];
    expect(items.length).toBeGreaterThan(1);
    for (const item of items) {
      const c = classes(item);
      expect(c).not.toContain('rounded-full');
      expect(hasBorder(item)).toBe(false);
      expect(c).toContain('rounded-[0.5rem]');
      expect(c).toContain('h-9');
      expect(c.some((x) => x.includes('var(--radius'))).toBe(false);
    }
    const current = d.querySelector('header nav[aria-label="Sections"] a[aria-current="page"]');
    expect(current?.getAttribute('href')).toBe('/tools/text/');
    expect(classes(current)).toContain('bg-muted');
    // The base class carries bg-transparent, and Tailwind emits it after bg-muted, so a plain bg-muted
    // loses. A variant is emitted after base utilities, so the current page really shows bg-muted.
    expect(classes(current)).toContain('aria-[current=page]:bg-muted');
  });

  it('has a rounded-md square logo, one outline search button and a theme button of the same height', async () => {
    const html = await astro(Header, HEADER);
    const d = doc(html);
    expect(html).not.toContain('rounded-full');
    expect(classes(d.querySelector('[data-oriz-logo]'))).toContain('rounded-[0.5rem]');
    const search = d.querySelectorAll('[data-oriz-palette-open]');
    expect(search).toHaveLength(1);
    expect(classes(search[0])).toEqual(expect.arrayContaining(['border', 'h-11', 'md:h-9', 'rounded-[0.5rem]']));
    expect(classes(d.querySelector('summary[aria-label="Theme"]'))).toEqual(
      expect.arrayContaining(['size-11', 'md:size-9', 'rounded-[0.5rem]']),
    );
  });

  it('drops a nav item whose label repeats and names the dropdown "More tools"', async () => {
    const d = doc(await astro(Header, HEADER));
    const labels = [...d.querySelectorAll('header nav[aria-label="Sections"] > ul > li > a')].map((a) =>
      a.textContent?.trim(),
    );
    expect(labels).toEqual(['Tools', 'Text tools']);
    expect(d.querySelector('header nav[aria-label="Sections"] summary')?.textContent?.trim()).toBe('More tools');
    const dropdown = [...d.querySelectorAll('header nav[aria-label="Sections"] details a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(dropdown).toEqual(['/tools/text/word-counter/', '/tools/text/slug/']);
  });

  it('is not sticky', async () => {
    const html = await astro(Header, HEADER);
    expect(html).not.toMatch(/\bsticky\b/);
  });

  it('puts the sidebar items and group headings into the phone menu', async () => {
    const d = doc(await astro(Header, HEADER));
    const menu = d.querySelector('nav[aria-label="Sections (menu)"]');
    expect(menu).not.toBeNull();
    const text = menu?.textContent ?? '';
    for (const s of ['Home', 'Counting', 'Word counter', 'Cleaning', 'Text cleaner', 'More tools', 'Slug generator'])
      expect(text).toContain(s);
    const hrefs = [...(menu?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe('Header model', () => {
  it('feeds site search items into the one kit palette, with groups', () => {
    const m = headerModel(HEADER, '/tools/text/');
    expect(m.palette).toContainEqual(expect.objectContaining({ label: 'Quick start', group: 'Docs' }));
    expect(m.palette).toContainEqual(expect.objectContaining({ label: 'Text cleaner', group: 'Cleaning' }));
    expect(new Set(m.palette.map((p) => p.href)).size).toBe(m.palette.length);
  });
  it('keeps a custom dropdown label unless it repeats a nav label', () => {
    expect(headerModel({ ...HEADER, toolsLabel: 'All text tools' }).toolsLabel).toBe('All text tools');
    expect(headerModel({ ...HEADER, toolsLabel: 'Tools' }).toolsLabel).toBe('More tools');
  });
});

describe('Sidebar (Astro)', () => {
  it('renders a plain full-height list with group headings, a collapsible group and the current item', async () => {
    const d = doc(await astro(Sidebar, SIDEBAR, '/tools/text/word-counter/'));
    const nav = d.querySelector('nav');
    expect(classes(nav)).toEqual(expect.arrayContaining(['hidden', 'w-56', 'shrink-0', 'border-r', 'p-3', 'md:block']));
    expect(nav?.outerHTML).not.toMatch(/\bsticky\b/);
    expect(d.querySelector('[data-oriz-sidebar-heading]')?.textContent?.trim()).toBe('Counting');
    const details = d.querySelector('details');
    expect(details?.querySelector('summary')?.textContent?.trim()).toBe('Cleaning');
    expect(details?.hasAttribute('open')).toBe(false);
    const current = d.querySelector('a[aria-current="page"]');
    expect(current?.getAttribute('href')).toBe('/tools/text/word-counter/');
    expect(classes(current)).toEqual(expect.arrayContaining(['bg-muted', 'font-medium']));
  });
  it('opens a collapsible group that holds the current page', async () => {
    const d = doc(await astro(Sidebar, SIDEBAR, '/tools/text/clean/'));
    expect(d.querySelector('details')?.hasAttribute('open')).toBe(true);
  });
});

describe('Footer (Astro)', () => {
  const props = {
    name: 'Oriz Guides',
    blurb: 'Plain guides.',
    links: [{ label: 'All hubs', href: '/blog/' }],
    more: [{ label: 'Source code (MIT)', href: 'https://github.com/chirag127/oriz-guides' }],
  };
  it('says AGPL-3.0-or-later and never MIT', async () => {
    const html = await astro(Footer, props);
    expect(html).toContain('AGPL-3.0-or-later');
    expect(html).not.toMatch(/\bMIT\b/);
  });
  it('has the Legal column with one link named Cookies and up to 4 columns', async () => {
    const d = doc(await astro(Footer, props));
    expect(classes(d.querySelector('footer > div'))).toContain('lg:grid-cols-4');
    const legal = d.querySelector('nav[aria-label="Footer: Legal"]');
    const labels = [...(legal?.querySelectorAll('a') ?? [])].map((a) => a.textContent?.trim());
    expect(labels).toContain('Cookies');
    expect(labels).not.toContain('Cookie policy');
    expect(LEGAL_LINKS.map((l) => l.label)).toEqual(['Privacy policy', 'Terms of use', 'Cookies']);
  });
});

const CARDS = [
  { title: 'Word counter', href: '/tools/text/word-counter/', description: 'Count words.', badge: 12, arrow: true },
  { title: 'Case converter', href: '/tools/text/case/', description: 'Change case.', icon: FileTextIcon },
];

describe('CardGrid and Toc (Astro)', () => {
  it('renders link cards in the shadcn card look with badge, icon and arrow', async () => {
    const d = doc(await astro(CardGrid, { items: CARDS, cols: 3 }));
    expect(classes(d.querySelector('ul'))).toEqual(
      expect.arrayContaining(['grid', 'gap-4', 'sm:grid-cols-2', 'lg:grid-cols-3']),
    );
    const links = d.querySelectorAll('ul > li > a');
    expect(links).toHaveLength(2);
    expect(classes(links[0])).toEqual(expect.arrayContaining(['rounded-xl', 'border', 'hover:bg-muted/50']));
    expect(links[0].querySelector('[data-oriz-card-badge]')?.textContent?.trim()).toBe('12');
    expect(links[0].querySelector('svg.lucide-arrow-right')).not.toBeNull();
    expect(links[1].querySelector('[data-oriz-card-icon] svg')).not.toBeNull();
    expect(links[1].querySelector('[data-oriz-card-description]')?.textContent?.trim()).toBe('Change case.');
  });
  it('CategoryGrid uses the same kit card', async () => {
    const d = doc(
      await astro(CategoryGrid, {
        entries: [{ name: 'Text', path: '/tools/text/', description: 'Text tools.', status: 'live', liveCount: 14 }],
      }),
    );
    expect(classes(d.querySelector('ul > li > a'))).toEqual(
      expect.arrayContaining(['rounded-xl', 'hover:bg-muted/50']),
    );
    expect(d.querySelector('[data-oriz-card-badge]')?.textContent?.trim()).toBe('14 live');
  });
  it('renders the "On this page" TOC hidden below lg and not sticky', async () => {
    const html = await astro(Toc, {
      items: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B', depth: 3 },
      ],
    });
    const nav = doc(html).querySelector('nav[aria-label="On this page"]');
    expect(classes(nav)).toEqual(expect.arrayContaining(['hidden', 'lg:block']));
    expect(html).not.toMatch(/\bsticky\b/);
    expect(nav?.querySelectorAll('a')).toHaveLength(2);
  });
});

describe('Page frame and guide layout (Astro)', () => {
  const shell = {
    title: 'T',
    description: 'D',
    siteName: 'S',
    siteUrl: 'https://oriz.in',
    header: HEADER,
    footer: { name: 'Oriz Text Tools', blurb: 'Free text tools.' },
  };
  it('PageFrame puts header, sidebar, main, right TOC and footer in one frame', async () => {
    const html = await astro(PageFrame, { ...shell, sidebar: SIDEBAR, toc: [{ id: 'a', label: 'A' }] });
    const d = doc(html.replace(/^[\s\S]*?<body/, '<div').replace(/<\/body>[\s\S]*$/, '</div>'));
    expect(d.querySelector('header')).not.toBeNull();
    expect(d.querySelector('nav[aria-label="Sidebar"].w-56')).not.toBeNull();
    const main = d.querySelector('main#main');
    expect(main?.querySelector('[data-oriz-frame-content]')).not.toBeNull();
    expect(main?.querySelector('nav[aria-label="On this page"]')).not.toBeNull();
    expect(classes(main?.querySelector('[data-oriz-frame-grid]') ?? null)).toContain(
      'lg:grid-cols-[minmax(0,1fr)_17rem]',
    );
    expect(d.querySelector('footer')?.textContent).toContain('AGPL-3.0-or-later');
    expect(html).not.toMatch(/\bsticky\b/);
  });
  it('GuideLayout puts the TOC in the right column, not a floating left box', async () => {
    const html = await astro(GuideLayout, {
      ...shell,
      name: 'Oriz Guides',
      homeHref: '/blog/',
      blurb: 'Guides.',
      toc: [{ id: 'a', label: 'A' }],
    });
    expect(html).not.toMatch(/\bsticky\b|order-first/);
    const d = doc(html.replace(/^[\s\S]*?<body/, '<div').replace(/<\/body>[\s\S]*$/, '</div>'));
    const toc = d.querySelector('nav[aria-label="On this page"]');
    expect(classes(toc)).toEqual(expect.arrayContaining(['hidden', 'lg:block']));
    expect(classes(d.querySelector('[data-guide-layout]'))).toContain('lg:grid-cols-[minmax(0,1fr)_17rem]');
  });
});

describe('React parts match the Astro parts', () => {
  const react = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
  it('Header', async () => {
    const a = firstShape(await astro(Header, HEADER), 'header');
    const r = firstShape(react(createElement(OrizHeader, { ...HEADER, currentPath: '/tools/text/' })), 'header');
    expect(r).toBe(a);
  });
  it('Sidebar', async () => {
    const a = firstShape(await astro(Sidebar, SIDEBAR, '/tools/text/clean/'), 'nav');
    const r = firstShape(react(createElement(OrizSidebar, { ...SIDEBAR, currentPath: '/tools/text/clean/' })), 'nav');
    expect(r).toBe(a);
  });
  it('Footer', async () => {
    const props = { name: 'N', blurb: 'B', links: [{ label: 'L', href: '/l/' }] };
    expect(firstShape(react(createElement(OrizFooter, props)), 'footer')).toBe(
      firstShape(await astro(Footer, props), 'footer'),
    );
  });
  it('CardGrid', async () => {
    expect(firstShape(react(createElement(OrizCardGrid, { items: CARDS })), 'ul')).toBe(
      firstShape(await astro(CardGrid, { items: CARDS }), 'ul'),
    );
  });
  it('Toc', async () => {
    const items = [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B', depth: 3 },
    ];
    expect(firstShape(react(createElement(OrizToc, { items })), 'nav')).toBe(
      firstShape(await astro(Toc, { items }), 'nav'),
    );
  });
});

describe('package exports and Tailwind sources', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  it('exports every part for Astro and React and ships the class source', () => {
    for (const p of [
      './PageFrame.astro',
      './CardGrid.astro',
      './LinkCard.astro',
      './Toc.astro',
      './react',
      './shell.css',
    ]) {
      expect(pkg.exports[p]).toBeDefined();
    }
    expect(pkg.files).toEqual(expect.arrayContaining(['src/shell', 'shell.css']));
  });
  it('shell.css adds @source for the built JS and the class source', () => {
    const css = readFileSync(new URL('../shell.css', import.meta.url), 'utf8');
    expect(css).toContain('@source "./dist"');
    expect(css).toContain('@source "./src"');
  });
});
