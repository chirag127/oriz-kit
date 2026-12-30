// Gaps reported by site agents while moving the Oriz sites onto the kit shell (December 2026). Each block fails on
// 36f749c and passes after the fix. Astro parts render through the Astro container API; React parts through
// react-dom/server, and twins must produce the same shape.
import { readFileSync } from 'node:fs';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import BaseLayout from '@chirag127/oriz-astro/BaseLayout.astro';
import Breadcrumbs from '@chirag127/oriz-astro/Breadcrumbs.astro';
import CardGrid from '@chirag127/oriz-astro/CardGrid.astro';
import Footer from '@chirag127/oriz-astro/Footer.astro';
import Header from '@chirag127/oriz-astro/Header.astro';
import LinkCard from '@chirag127/oriz-astro/LinkCard.astro';
import PageFrame from '@chirag127/oriz-astro/PageFrame.astro';
import Sidebar from '@chirag127/oriz-astro/Sidebar.astro';
import ToolPage from '@chirag127/oriz-astro/ToolPage.astro';
import * as react from '../src/index.js';
import * as model from '../src/model.js';
import { astro, bodyDoc, classes, doc, firstShape, hrefs } from './helpers.js';

const r = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
// biome-ignore lint/suspicious/noExplicitAny: the React parts are looked up by name so missing ones fail as tests.
const R = react as Record<string, any>;
// biome-ignore lint/suspicious/noExplicitAny: same for model helpers that do not exist yet.
const M = model as Record<string, any>;

const PREFIX_ENV = 'ORIZ_PATH_PREFIX';
const oldPrefix = process.env[PREFIX_ENV];
afterEach(() => {
  if (oldPrefix === undefined) delete process.env[PREFIX_ENV];
  else process.env[PREFIX_ENV] = oldPrefix;
});

const SHOP_HEADER = {
  name: 'Oriz Shop',
  homeHref: '/shop/',
  nav: [
    { label: 'Shop', href: '/shop/' },
    { label: 'Deals', href: '/shop/deals/' },
  ],
};
const SHOP_SIDEBAR = { items: [{ label: 'Deals', href: '/shop/deals/' }] };
const currentHref = (root: ParentNode | null | undefined, selector: string) =>
  root?.querySelector(`${selector} a[aria-current="page"]`)?.getAttribute('href') ?? null;

describe('gap 1: current page under a URL prefix', () => {
  it('model adds the prefix once and keeps an explicit currentPath', () => {
    expect(M.withPathPrefix?.('/deals/', '/shop/')).toBe('/shop/deals/');
    expect(M.withPathPrefix?.('/shop/deals/', 'shop')).toBe('/shop/deals/');
    expect(M.withPathPrefix?.('/deals/', '')).toBe('/deals/');
    expect(M.shellCurrentPath?.({}, '/deals/', '/', '/shop')).toBe('/shop/deals/');
    expect(M.shellCurrentPath?.({}, '/shop/deals/', '/shop/', '')).toBe('/shop/deals/');
    expect(M.shellCurrentPath?.({ currentPath: '/shop/' }, '/deals/', '/', '/shop')).toBe('/shop/');
  });
  it('Astro Header marks the current page from ORIZ_PATH_PREFIX', async () => {
    process.env[PREFIX_ENV] = '/shop';
    const d = doc(await astro(Header, SHOP_HEADER, '/deals/'));
    expect(currentHref(d, 'nav[aria-label="Sections"]')).toBe('/shop/deals/');
    expect(currentHref(d, 'nav[aria-label="Sections (menu)"]')).toBe('/shop/deals/');
  });
  it('Astro Header: an explicit currentPath still wins', async () => {
    process.env[PREFIX_ENV] = '/shop';
    const d = doc(await astro(Header, { ...SHOP_HEADER, currentPath: '/shop/' }, '/deals/'));
    expect(currentHref(d, 'nav[aria-label="Sections"]')).toBe('/shop/');
  });
  it('a site whose links leave the prefix out keeps its current page (backward compatible)', async () => {
    process.env[PREFIX_ENV] = '/shop';
    const plain = { name: 'Oriz Shop', homeHref: '/', nav: [{ label: 'Deals', href: '/deals/' }] };
    const d = doc(await astro(Header, plain, '/deals/'));
    expect(currentHref(d, 'nav[aria-label="Sections"]')).toBe('/deals/');
    const s = doc(await astro(Sidebar, { items: [{ label: 'Deals', href: '/deals/' }] }, '/deals/'));
    expect(currentHref(s, 'nav')).toBe('/deals/');
  });
  it('Astro Sidebar marks the current page from ORIZ_PATH_PREFIX', async () => {
    process.env[PREFIX_ENV] = 'shop/';
    const d = doc(await astro(Sidebar, SHOP_SIDEBAR, '/deals/'));
    expect(currentHref(d, 'nav')).toBe('/shop/deals/');
  });
  it('Astro PageFrame marks header and sidebar from ORIZ_PATH_PREFIX', async () => {
    process.env[PREFIX_ENV] = '/shop';
    const html = await astro(
      PageFrame,
      {
        title: 'T',
        description: 'D',
        siteName: 'S',
        siteUrl: 'https://oriz.in',
        header: SHOP_HEADER,
        sidebar: SHOP_SIDEBAR,
        footer: { name: 'Oriz Shop', blurb: 'B' },
      },
      '/deals/',
    );
    const d = bodyDoc(html);
    expect(currentHref(d, 'nav[aria-label="Sections"]')).toBe('/shop/deals/');
    expect(currentHref(d, 'nav[aria-label="Sidebar"]')).toBe('/shop/deals/');
  });
  it('React parts take pathPrefix', () => {
    const h = doc(r(createElement(R.OrizHeader, { ...SHOP_HEADER, currentPath: '/deals/', pathPrefix: '/shop' })));
    expect(currentHref(h, 'nav[aria-label="Sections"]')).toBe('/shop/deals/');
    const s = doc(r(createElement(R.OrizSidebar, { ...SHOP_SIDEBAR, currentPath: '/deals/', pathPrefix: '/shop' })));
    expect(currentHref(s, 'nav')).toBe('/shop/deals/');
  });
});

describe('gap 2: footer "More" column clash', () => {
  const props = {
    name: 'Oriz Shop',
    blurb: 'B',
    sectionTitle: 'More',
    home: { label: 'Oriz home', href: 'https://oriz.in/' },
    links: [
      { label: 'Oriz home', href: 'https://oriz.in' },
      { label: 'Blog', href: '/blog/' },
    ],
    more: [
      { label: 'Blog', href: '/blog/' },
      { label: 'Status', href: '/status/' },
    ],
  };
  it('Astro Footer merges a site "More" column into the kit one and drops repeated links', async () => {
    const d = doc(await astro(Footer, props));
    const labels = [...d.querySelectorAll('footer nav')].map((n) => n.getAttribute('aria-label'));
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels.filter((l) => l === 'Footer: More')).toHaveLength(1);
    const all = hrefs(d.querySelector('footer'));
    expect(all.filter((h) => h?.replace(/\/$/, '') === 'https://oriz.in')).toHaveLength(1);
    expect(all.filter((h) => h === '/blog/')).toHaveLength(1);
    expect(hrefs(d.querySelector('nav[aria-label="Footer: More"]'))).toEqual([
      'https://oriz.in/',
      '/blog/',
      '/status/',
    ]);
  });
  it('React OrizFooter matches', async () => {
    expect(firstShape(r(createElement(R.OrizFooter, props)), 'footer')).toBe(
      firstShape(await astro(Footer, props), 'footer'),
    );
  });
  it('legalBase points the legal links at another domain; default stays /legal/', async () => {
    const base = { name: 'N', blurb: 'B', legal: [
      { label: 'Privacy policy', href: '/legal/privacy/' },
      { label: 'Terms of use', href: '/legal/terms/' },
      { label: 'Cookies', href: '/legal/cookies/' },
    ] };
    const d0 = doc(await astro(Footer, base));
    expect(hrefs(d0.querySelector('nav[aria-label="Footer: Legal"]'))).toEqual([
      '/legal/privacy/',
      '/legal/terms/',
      '/legal/cookies/',
    ]);
    const d1 = doc(await astro(Footer, { ...base, legalBase: 'https://oriz.in/' }));
    expect(hrefs(d1.querySelector('nav[aria-label="Footer: Legal"]'))).toEqual([
      'https://oriz.in/legal/privacy/',
      'https://oriz.in/legal/terms/',
      'https://oriz.in/legal/cookies/',
    ]);
    const rd = doc(r(createElement(R.OrizFooter, { ...base, legalBase: 'https://oriz.in' })));
    expect(hrefs(rd.querySelector('nav[aria-label="Footer: Legal"]'))[0]).toBe('https://oriz.in/legal/privacy/');
  });
});

describe('gap 3: ToolPage uses the kit cards', () => {
  const base = {
    name: 'Word counter',
    tagline: 'Count words.',
    steps: [{ title: 'Paste', text: 'Paste text.' }],
    faqs: [],
  };
  it('"Related tools" (old shape) renders kit LinkCards', async () => {
    const d = doc(
      await astro(ToolPage, {
        ...base,
        related: [{ name: 'Case', tagline: 'Change case.', href: '/tools/text/case/' }],
      }),
    );
    const a = d.querySelector('section[aria-labelledby="related"] ul > li > a');
    expect(classes(a)).toEqual(expect.arrayContaining(['rounded-xl', 'border', 'bg-card', 'hover:bg-muted/50']));
    expect(classes(a)).not.toContain('rounded-lg');
    expect(a?.querySelector('[data-oriz-card-description]')?.textContent?.trim()).toBe('Change case.');
    expect(a?.querySelector('svg.lucide-arrow-right')).not.toBeNull();
  });
  it('"Related tools" accepts LinkCardItem[]', async () => {
    const d = doc(
      await astro(ToolPage, {
        ...base,
        related: [{ title: 'Slug', description: 'Make slugs.', href: '/tools/text/slug/', badge: 'New' }],
      }),
    );
    const a = d.querySelector('section[aria-labelledby="related"] ul > li > a');
    expect(a?.textContent).toContain('Slug');
    expect(a?.querySelector('[data-oriz-card-badge]')?.textContent?.trim()).toBe('New');
  });
  it('"How to" steps are non-link cards with the shadcn card look', async () => {
    const d = doc(await astro(ToolPage, base));
    const step = d.querySelector('section[aria-labelledby="how-to"] ol > li');
    expect(classes(step)).toEqual(expect.arrayContaining(['rounded-xl', 'border', 'bg-card']));
    expect(classes(step)).not.toContain('rounded-lg');
    expect(step?.querySelector('a')).toBeNull();
  });
});

describe('gap 4: external links in cards', () => {
  it('model detects external links', () => {
    expect(M.isExternalHref?.('https://github.com/chirag127')).toBe(true);
    expect(M.isExternalHref?.('//example.com/x')).toBe(true);
    expect(M.isExternalHref?.('https://oriz.in/tools/')).toBe(true);
    expect(M.isExternalHref?.('https://www.oriz.in/')).toBe(true);
    expect(M.isExternalHref?.('/tools/')).toBe(false);
    expect(M.isExternalHref?.('mailto:a@example.com')).toBe(false);
    expect(M.isExternalHref?.('/tools/', true)).toBe(true);
    expect(M.isExternalHref?.('https://github.com/', false)).toBe(false);
  });
  it('Astro LinkCard: auto-detected external link opens in a new tab with noopener and a label', async () => {
    const d = doc(await astro(LinkCard, { title: 'Source', href: 'https://github.com/chirag127' }));
    const a = d.querySelector('a');
    expect(a?.getAttribute('target')).toBe('_blank');
    expect(a?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(a?.querySelector('.sr-only')?.textContent?.trim()).toBe('(opens in a new tab)');
    expect(a?.querySelector('svg.lucide-external-link')).not.toBeNull();
  });
  it('Astro LinkCard: internal links stay in the tab; `external` overrides', async () => {
    for (const href of ['/tools/', 'https://oriz.in/tools/']) {
      const a = doc(await astro(LinkCard, { title: 'T', href, external: false })).querySelector('a');
      expect(a?.hasAttribute('target')).toBe(false);
      expect(a?.hasAttribute('rel')).toBe(false);
    }
    const forced = doc(await astro(LinkCard, { title: 'T', href: '/x/', external: true })).querySelector('a');
    expect(forced?.getAttribute('rel')).toBe('noopener noreferrer');
    const off = doc(await astro(LinkCard, { title: 'T', href: 'https://github.com/', external: false })).querySelector(
      'a',
    );
    expect(off?.hasAttribute('target')).toBe(false);
  });
  it('React OrizCardGrid matches, external marks included', async () => {
    const items = [
      { title: 'Source', href: 'https://github.com/chirag127', description: 'Code.' },
      { title: 'Tools', href: '/tools/', arrow: true },
      { title: 'Forced', href: '/x/', external: true },
    ];
    const rh = r(createElement(R.OrizCardGrid, { items }));
    expect(doc(rh).querySelector('a[target="_blank"][rel="noopener noreferrer"]')).not.toBeNull();
    expect(firstShape(rh, 'ul')).toBe(firstShape(await astro(CardGrid, { items }), 'ul'));
  });
});

describe('React OrizBreadcrumbs', () => {
  const items = [
    { label: 'Home', href: '/' },
    { label: 'Tools', href: '/tools/' },
    { label: 'Video', href: '/tools/video/' },
  ];
  it('matches Breadcrumbs.astro', async () => {
    expect(R.OrizBreadcrumbs).toBeTypeOf('function');
    expect(firstShape(r(createElement(R.OrizBreadcrumbs, { items })), 'nav')).toBe(
      firstShape(await astro(Breadcrumbs, { items }), 'nav'),
    );
  });
});

/** Stands in for next/link: renders an <a> marked data-router. */
const RouterLink = ({ children, ...rest }: { children?: ReactNode }) =>
  createElement('a', { ...rest, 'data-router': '' }, children);

describe('React linkComponent', () => {
  it('landing tasks route only same-tab root-relative links, including their footer', () => {
    const d = doc(r(createElement(react.OrizLandingHero, {
      titleId: 'router-landing', title: 'Tasks', linkComponent: RouterLink,
      actions: [{ label: 'Tools', href: '/tools/' }],
      tasks: {
        label: 'Choose a task',
        items: [
          { title: 'Internal', description: 'Routed.', href: '/task/' },
          { title: 'External', description: 'New tab.', href: 'https://example.invalid/task' },
          { title: 'Forced external', description: 'New tab override.', href: '/separate/', external: true },
          { title: 'Same-tab external', description: 'Native anchor.', href: 'https://example.invalid/same', external: false },
          { title: 'Same site absolute', description: 'Native anchor.', href: 'https://oriz.in/task/', external: false },
          { title: 'Jump', description: 'Native fragment.', href: '#details' },
          { title: 'Protocol relative', description: 'New tab.', href: '//example.invalid/task' },
        ],
        link: { label: 'More tasks', href: '/more/' },
      },
    })));
    expect([...d.querySelectorAll('a[data-router]')].map((a) => a.getAttribute('href'))).toEqual(['/tools/', '/task/', '/more/']);
    expect([...d.querySelectorAll('a[target="_blank"]')].map((a) => a.getAttribute('href'))).toEqual([
      'https://example.invalid/task', '/separate/', '//example.invalid/task',
    ]);
    for (const anchor of d.querySelectorAll('a[target="_blank"]')) {
      expect(anchor.getAttribute('rel')).toBe('noopener noreferrer');
      expect(anchor.hasAttribute('data-router')).toBe(false);
      expect(anchor.textContent).toContain('(opens in a new tab)');
    }
  });
  it('OrizHeader, OrizSidebar and OrizLinkCard use it for internal links only', () => {
    const h = doc(
      r(createElement(R.OrizHeader, { ...SHOP_HEADER, currentPath: '/shop/deals/', linkComponent: RouterLink })),
    );
    const nav = h.querySelector('nav[aria-label="Sections"] a[aria-current="page"]');
    expect(nav?.hasAttribute('data-router')).toBe(true);
    expect(h.querySelector('header > div > a')?.hasAttribute('data-router')).toBe(true);
    const s = doc(r(createElement(R.OrizSidebar, { ...SHOP_SIDEBAR, linkComponent: RouterLink })));
    expect(s.querySelector('a')?.hasAttribute('data-router')).toBe(true);
    const cards = doc(
      r(
        createElement(R.OrizCardGrid, {
          items: [
            { title: 'In', href: '/in/', tone: 'violet' },
            { title: 'Out', href: 'https://github.com/', tone: 'blue' },
            { title: 'Forced', href: '/forced/', external: true, tone: 'amber' },
          ],
          linkComponent: RouterLink,
        }),
      ),
    );
    const [inside, outside, forced] = [...cards.querySelectorAll('a')];
    expect(inside?.hasAttribute('data-router')).toBe(true);
    expect(inside?.classList.contains('oriz-tone-violet')).toBe(true);
    expect(outside?.hasAttribute('data-router')).toBe(false);
    expect(forced?.hasAttribute('data-router')).toBe(false);
    expect(forced?.getAttribute('target')).toBe('_blank');
  });
  it('landing parts route only internal same-tab links, keeping hash and external links native', () => {
    const hero = doc(r(createElement(R.OrizLandingHero, {
      titleId: 'landing', title: 'Landing', linkComponent: RouterLink,
      actions: [
        { label: 'Tools', href: '/tools/' },
        { label: 'Source', href: 'https://example.invalid/source' },
        { label: 'New tab', href: '/new/', external: true },
      ],
      summary: { label: 'Summary', stats: [{ label: 'Live', value: 0 }], link: { label: 'Browse', href: '#categories' } },
    })));
    expect(hero.querySelector('a[href="/tools/"]')?.hasAttribute('data-router')).toBe(true);
    expect(hero.querySelector('a[href="https://example.invalid/source"]')?.hasAttribute('data-router')).toBe(false);
    expect(hero.querySelector('a[href="/new/"]')?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(hero.querySelector('a[href="/new/"]')?.hasAttribute('data-router')).toBe(false);
    expect(hero.querySelector('a[href="#categories"]')?.hasAttribute('data-router')).toBe(false);
    const heading = doc(r(createElement(R.OrizSectionHeading, {
      id: 'topics', title: 'Topics', link: { label: 'Browse topics', href: '/topics/' }, linkComponent: RouterLink,
    })));
    expect(heading.querySelector('a')?.hasAttribute('data-router')).toBe(true);
    const panel = doc(r(createElement(R.OrizStatPanel, {
      label: 'Counts', stats: [{ label: 'Topics', value: 1 }], link: { label: 'Topics', href: '/topics/' }, linkComponent: RouterLink,
    })));
    expect(panel.querySelector('a')?.hasAttribute('data-router')).toBe(true);
  });
  it('default is still a plain <a>', () => {
    const s = doc(r(createElement(R.OrizSidebar, SHOP_SIDEBAR)));
    expect(s.querySelector('a')?.hasAttribute('data-router')).toBe(false);
  });
});

describe('phone menu: no second "Home"', () => {
  const READ = {
    name: 'Oriz Read',
    homeHref: '/read/',
    sidebar: { groups: [{ label: 'Hubs', items: [{ label: 'Home', href: '/read/home/' }] }] },
  };
  it('drops the default top item when another menu item is named "Home"', async () => {
    const m = model.headerModel(READ, '/read/');
    expect(m.menuTop.map((i) => i.label)).not.toContain('Home');
    const menu = doc(await astro(Header, READ, '/read/')).querySelector('nav[aria-label="Sections (menu)"]');
    const labels = [...(menu?.querySelectorAll('a') ?? [])].map((a) => a.textContent?.trim());
    expect(labels.filter((l) => l === 'Home')).toHaveLength(1);
  });
  it('keeps the top item when nothing repeats it', () => {
    expect(model.headerModel({ name: 'Oriz Read', homeHref: '/read/' }).menuTop[0]).toEqual({
      label: 'Home',
      href: '/read/',
    });
  });
});

describe('BaseLayout twitterCard', () => {
  const props = { title: 'T', description: 'D', siteName: 'S', siteUrl: 'https://oriz.in' };
  const card = (html: string) => /<meta name="twitter:card" content="([^"]+)"/.exec(html)?.[1];
  it('defaults to summary and accepts summary_large_image (also through PageFrame)', async () => {
    expect(card(await astro(BaseLayout, props))).toBe('summary');
    expect(card(await astro(BaseLayout, { ...props, twitterCard: 'summary_large_image' }))).toBe('summary_large_image');
    const frame = {
      ...props,
      twitterCard: 'summary_large_image',
      header: { name: 'Oriz X', homeHref: '/x/' },
      footer: { name: 'X', blurb: 'B' },
    };
    expect(card(await astro(PageFrame, frame))).toBe('summary_large_image');
  });
});

const LONG = {
  name: 'Oriz Me',
  homeHref: '/',
  sidebar: {
    groups: [
      { label: 'Notes', collapsible: true, items: [{ label: 'Books', href: '/notes/books/' }] },
      { label: 'Plain', items: [{ label: 'About', href: '/about/' }] },
    ],
  },
};

describe('phone menu: collapsible sidebar groups', () => {
  it('renders a collapsible group as details/summary, open when it holds the current page', async () => {
    const menu = (html: string) => doc(html).querySelector('nav[aria-label="Sections (menu)"]');
    const closed = menu(await astro(Header, LONG, '/about/'));
    const details = closed?.querySelector('details');
    expect(details?.querySelector('summary')?.textContent?.trim()).toBe('Notes');
    expect(details?.hasAttribute('open')).toBe(false);
    expect(closed?.querySelectorAll('details')).toHaveLength(1);
    const open = menu(await astro(Header, LONG, '/notes/books/'));
    expect(open?.querySelector('details')?.hasAttribute('open')).toBe(true);
  });
  it('React OrizHeader matches', async () => {
    const a = firstShape(await astro(Header, LONG, '/notes/books/'), 'header');
    expect(firstShape(r(createElement(R.OrizHeader, { ...LONG, currentPath: '/notes/books/' })), 'header')).toBe(a);
  });
});

const NESTED = {
  items: [
    {
      label: 'Guides',
      href: '/guides/',
      items: [
        { label: 'Setup', href: '/guides/setup/' },
        { label: 'Deploy', href: '/guides/deploy/' },
      ],
    },
    { label: 'About', href: '/about/' },
  ],
};

describe('sidebar child items', () => {
  it('shows children one level deeper while the parent or a child is current', async () => {
    const open = doc(await astro(Sidebar, NESTED, '/guides/setup/'));
    const kids = open.querySelector('li > ul');
    expect(hrefs(kids)).toEqual(['/guides/setup/', '/guides/deploy/']);
    expect(kids?.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('/guides/setup/');
    expect(hrefs(doc(await astro(Sidebar, NESTED, '/guides/')).querySelector('li > ul'))).toHaveLength(2);
    expect(doc(await astro(Sidebar, NESTED, '/about/')).querySelector('li > ul')).toBeNull();
  });
  it('React OrizSidebar matches and the phone menu shows the children too', async () => {
    expect(firstShape(r(createElement(R.OrizSidebar, { ...NESTED, currentPath: '/guides/setup/' })), 'nav')).toBe(
      firstShape(await astro(Sidebar, NESTED, '/guides/setup/'), 'nav'),
    );
    const menu = doc(await astro(Header, { name: 'Oriz G', homeHref: '/', sidebar: NESTED }, '/guides/setup/'));
    expect(hrefs(menu.querySelector('nav[aria-label="Sections (menu)"] li > ul'))).toEqual([
      '/guides/setup/',
      '/guides/deploy/',
    ]);
  });
});

describe('package.json peers', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  it('does not require Astro for React consumers', () => {
    expect(pkg.peerDependencies.astro).toBeUndefined();
    expect(pkg.dependencies.astro).toBeUndefined();
  });
  it('lucide-react peer range includes 1.89.0, which sites use', () => {
    expect(pkg.peerDependencies['lucide-react']).toBe('^1.89.0');
  });
});
