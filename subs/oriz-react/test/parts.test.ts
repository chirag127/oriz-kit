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
import CardGrid from '@chirag127/oriz-astro/CardGrid.astro';
import CategoryGrid from '@chirag127/oriz-astro/CategoryGrid.astro';
import Footer from '@chirag127/oriz-astro/Footer.astro';
import GuideLayout from '@chirag127/oriz-astro/GuideLayout.astro';
import Header from '@chirag127/oriz-astro/Header.astro';
import LandingHero from '@chirag127/oriz-astro/LandingHero.astro';
import PageFrame from '@chirag127/oriz-astro/PageFrame.astro';
import SectionHeading from '@chirag127/oriz-astro/SectionHeading.astro';
import StatPanel from '@chirag127/oriz-astro/StatPanel.astro';
import TaskPanel from '@chirag127/oriz-astro/TaskPanel.astro';
import Sidebar from '@chirag127/oriz-astro/Sidebar.astro';
import Toc from '@chirag127/oriz-astro/Toc.astro';
import { OrizCardGrid, OrizFooter, OrizHeader, OrizLandingHero, OrizSectionHeading, OrizSidebar, OrizStatPanel, OrizTaskPanel, OrizToc } from '../src/index.js';
import { headerModel, type LandingHeroProps, type LinkCardItem, type LinkCardTone, type SectionHeadingProps, type StatPanelProps, type TaskPanelProps } from '../src/model.js';

const LEGAL_LINKS = [
  { label: 'Privacy policy', href: '/legal/privacy/' },
  { label: 'Terms of use', href: '/legal/terms/' },
  { label: 'Cookies', href: '/legal/cookies/' },
];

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

const KEEP = /^(class|href|target|rel|id|role|type|open|for|aria-.+|data-oriz-.+|data-theme-choice|data-toc)$/;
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
    expect(classes(nav)).toEqual(expect.arrayContaining(['hidden', 'w-56', 'shrink-0', 'border-r', 'md:block']));
    expect(nav?.outerHTML).not.toMatch(/\bsticky\b/);
    expect(d.querySelector('[data-oriz-sidebar-heading]')?.textContent?.trim()).toBe('Counting');
    const details = d.querySelector('details');
    expect(details?.querySelector('summary')?.textContent?.trim()).toBe('Cleaning');
    expect(details?.hasAttribute('open')).toBe(false);
    const current = d.querySelector('a[aria-current="page"]');
    expect(current?.getAttribute('href')).toBe('/tools/text/word-counter/');
    expect(classes(current)).toContain('bg-muted');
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
    legal: LEGAL_LINKS,
    license: 'MIT',
    sourceHref: 'https://github.com/chirag127',
    links: [{ label: 'All hubs', href: '/blog/' }],
    more: [{ label: 'Source code (MIT)', href: 'https://github.com/chirag127/oriz-guides' }],
  };
  it('says MIT and preserves MIT source labels', async () => {
    const html = await astro(Footer, props);
    const d = doc(html);
    expect(d.querySelector('a[href="https://github.com/chirag127"]')?.textContent).toBe('MIT');
    expect(d.querySelector('a[href="https://github.com/chirag127/oriz-guides"]')?.textContent).toBe('Source code (MIT)');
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
    footer: { name: 'Oriz Text Tools', blurb: 'Free text tools.', license: 'MIT' },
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
    expect(d.querySelector('footer')?.textContent).toContain('MIT');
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
  it('uses caller identity without adding a brand, legal links or license', () => {
    const header = doc(renderToStaticMarkup(createElement(OrizHeader, { name: 'Acme', homeHref: '/acme/', search: false })));
    expect(header.querySelector('header > div > a')?.textContent).toBe('AAcme');
    expect(header.querySelector('header > div > a')?.getAttribute('href')).toBe('/acme/');
    const footer = doc(renderToStaticMarkup(createElement(OrizFooter, { name: 'Acme', blurb: 'Tools.' })));
    expect(footer.querySelector('footer')?.textContent).not.toMatch(/Oriz|Chirag|MIT/);
    expect(footer.querySelector('nav[aria-label="Footer: Legal"]')).toBeNull();
    expect(footer.querySelector('a')).toBeNull();
    const configured = doc(renderToStaticMarkup(createElement(OrizFooter, {
      name: 'Acme', blurb: 'Tools.', copyright: 'Copyright Acme', license: 'Apache-2.0',
      sourceHref: 'https://example.com/source', home: { label: 'Acme home', href: '/' },
      legal: [{ label: 'Privacy', href: '/privacy/' }],
    })));
    expect(configured.querySelector('footer')?.textContent).toContain('Copyright Acme');
    expect(configured.querySelector('a[href="https://example.com/source"]')?.textContent).toBe('Apache-2.0');
    expect(configured.querySelector('a[href="/privacy/"]')?.textContent).toBe('Privacy');
  });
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
    const props = { name: 'N', blurb: 'B', links: [{ label: 'Source code (MIT)', href: '/source/' }] };
    expect(firstShape(react(createElement(OrizFooter, props)), 'footer')).toBe(
      firstShape(await astro(Footer, props), 'footer'),
    );
  });
  it('CardGrid', async () => {
    expect(firstShape(react(createElement(OrizCardGrid, { items: CARDS })), 'ul')).toBe(
      firstShape(await astro(CardGrid, { items: CARDS }), 'ul'),
    );
  });
  it('toned cards retain labels, badges, focus classes and external-link policy in both renderers', async () => {
    const tones: LinkCardTone[] = ['violet', 'blue', 'emerald', 'amber', 'rose'];
    const items: LinkCardItem[] = tones.map((tone) => ({
      title: `${tone} category`, href: `/category/${tone}/`, tone, icon: FileTextIcon, badge: 0, arrow: true,
    }));
    items.push(
      { title: 'Source', href: 'https://example.invalid/source', tone: 'blue' },
      { title: 'Same tab', href: 'https://example.invalid/same', tone: 'rose', external: false },
      { title: 'Explicit new tab', href: '/new/', tone: 'amber', external: true },
      { title: 'Ordinary card', href: '/ordinary/' },
    );
    const a = await astro(CardGrid, { items });
    const r = react(createElement(OrizCardGrid, { items }));
    expect(firstShape(r, 'ul')).toBe(firstShape(a, 'ul'));
    for (const html of [a, r]) {
      const d = doc(html);
      tones.forEach((tone) => {
        const link = d.querySelector(`a[href="/category/${tone}/"]`);
        expect(classes(link)).toContain(`oriz-tone-${tone}`);
        expect(classes(link)).toContain('focus-visible:ring-3');
        expect(link?.textContent).toContain(`${tone} category`);
        expect(link?.querySelector('[data-oriz-card-badge]')?.textContent?.trim()).toBe('0');
        expect(link?.querySelector('[data-oriz-card-icon]')?.getAttribute('aria-hidden')).toBe('true');
      });
      expect(d.querySelectorAll('a[target="_blank"][rel="noopener noreferrer"]')).toHaveLength(2);
      expect(d.querySelector('a[href="https://example.invalid/same"]')?.hasAttribute('target')).toBe(false);
      expect(d.querySelector('a[href="/ordinary/"]')?.className).not.toContain('oriz-tone-');
    }
  });
  it('TaskPanel renders readonly tasks as a named navigation list with one native link per row', async () => {
    const props: TaskPanelProps = {
      label: 'Choose a task',
      items: Object.freeze([
        Object.freeze({ title: 'Clean text', description: 'Count and tidy your text.', href: '/text/', icon: FileTextIcon, tone: 'blue' as const }),
        Object.freeze({ title: 'Read a source', description: 'Original reference.', href: 'https://example.invalid/source', tone: 'violet' as const }),
        Object.freeze({ title: 'Stay here', description: 'Same-tab override.', href: '//example.invalid/same', external: false }),
        Object.freeze({ title: 'Open separately', description: 'Explicit new tab.', href: '/new/', external: true }),
        Object.freeze({ title: 'Other section', description: 'Same Oriz site.', href: 'https://oriz.in/tools/', external: false }),
        Object.freeze({ title: 'LongUnbrokenTaskTitleForWrapping', description: 'A task without an icon or tone.', href: '#details' }),
      ]),
      link: { label: 'More tasks', href: '/tasks/', arrow: 'right' },
    };
    const a = await astro(TaskPanel, props);
    const r = react(createElement(OrizTaskPanel, props));
    expect(firstShape(r, 'nav')).toBe(firstShape(a, 'nav'));
    for (const html of [a, r]) {
      const d = doc(html);
      const nav = d.querySelector('nav[aria-label="Choose a task"]')!;
      expect(nav.querySelector('h2')?.textContent).toBe(props.label);
      const rows = [...nav.querySelectorAll('ul > li')];
      expect(rows).toHaveLength(props.items.length);
      rows.forEach((row, index) => {
        const item = props.items[index];
        expect(row.querySelectorAll('a')).toHaveLength(1);
        const anchor = row.querySelector('a')!;
        expect(anchor.getAttribute('href')).toBe(item.href);
        expect(anchor.textContent).toContain(item.title);
        expect(anchor.textContent).toContain(item.description);
        expect(anchor.tabIndex).toBe(0);
        expect(anchor.querySelector('button, a, input, [tabindex]')).toBeNull();
        for (const icon of anchor.querySelectorAll('svg')) {
          expect(icon.closest('[aria-hidden="true"]')).not.toBeNull();
        }
      });
      expect(nav.querySelectorAll('a[target="_blank"][rel="noopener noreferrer"]')).toHaveLength(2);
      for (const href of ['https://example.invalid/source', '/new/']) {
        const anchor = nav.querySelector(`a[href="${href}"]`)!;
        expect(anchor.querySelector('.sr-only')?.textContent).toBe('(opens in a new tab)');
        expect(anchor.querySelector('svg.lucide-external-link')).not.toBeNull();
      }
      for (const href of ['//example.invalid/same', 'https://oriz.in/tools/', '#details']) {
        const anchor = nav.querySelector(`a[href="${href}"]`)!;
        expect(anchor.hasAttribute('target')).toBe(false);
        expect(anchor.hasAttribute('rel')).toBe(false);
        expect(anchor.querySelector('.sr-only')).toBeNull();
      }
    }
  });
  it('LandingHero keeps actions, tasks and an optional summary in native focus order', async () => {
    const props: LandingHeroProps = {
      titleId: 'task-hero', title: 'Choose what to do',
      actions: [{ label: 'Tools', href: '/tools/' }, { label: 'Guides', href: '/blog/', variant: 'secondary' }],
      tasks: {
        label: 'Quick tasks', items: [{ title: 'Clean text', description: 'Tidy a paragraph.', href: '/text/' }],
        link: { label: 'More tasks', href: '/tasks/' },
      },
      summary: { label: 'Collection', stats: [{ label: 'Live', value: 0 }], link: { label: 'All sections', href: '#sections' } },
    };
    for (const variant of [undefined, 'directory'] as const) {
      for (const summary of [undefined, props.summary]) {
        const hero = { ...props, variant, summary };
        const outputs = [await astro(LandingHero, hero), react(createElement(OrizLandingHero, hero))];
        expect(firstShape(outputs[1], 'section')).toBe(firstShape(outputs[0], 'section'));
        for (const html of outputs) {
          const d = doc(html);
          expect(d.querySelector('section')?.classList.contains('oriz-landing-hero-directory')).toBe(variant === 'directory');
          expect(d.querySelector('section')?.getAttribute('aria-labelledby')).toBe(props.titleId);
          expect(d.querySelectorAll('h1')).toHaveLength(1);
          expect(d.querySelector('nav')?.getAttribute('aria-label')).toBe('Quick tasks');
          expect(d.querySelectorAll('aside')).toHaveLength(summary ? 1 : 0);
          if (summary) expect(d.querySelector('aside dd')?.textContent).toBe('0');
          const stops = [...d.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')];
          expect(stops.map((el) => el.getAttribute('href'))).toEqual([
            '/tools/', '/blog/', '/text/', '/tasks/', ...(summary ? ['#sections'] : []),
          ]);
          for (const stop of stops) {
            expect(stop.tabIndex).toBe(0);
            expect(stop.hasAttribute('tabindex')).toBe(false);
            stop.focus();
            expect(d.activeElement).toBe(stop);
          }
        }
      }
    }
  });
  it('task accents use the selected theme tone without coloring the task label', async () => {
    const props: TaskPanelProps = {
      label: 'Tasks', items: [{ title: 'Clean text', description: 'Tidy text.', href: '/text/', icon: FileTextIcon, tone: 'blue' }],
    };
    const css = readFileSync(new URL(import.meta.resolve('@chirag127/oriz-theme/shell.css')), 'utf8');
    for (const variant of [undefined, 'directory'] as const) {
      const hero: LandingHeroProps = {
        variant, titleId: 'tone-title', title: 'Everyday tools.', titleAccent: 'One place.',
        description: 'Find a useful task.', tasks: props,
      };
      const outputs = [await astro(LandingHero, hero), react(createElement(OrizLandingHero, hero))];
      expect(firstShape(outputs[1], 'section')).toBe(firstShape(outputs[0], 'section'));
      for (const html of [...outputs, await astro(TaskPanel, props), react(createElement(OrizTaskPanel, props))]) {
        for (const [ink, tone] of [['rgb(36, 27, 53)', 'rgb(30, 64, 175)'], ['rgb(247, 239, 255)', 'rgb(191, 219, 254)']]) {
          const d = doc(`<style>:root { color: ${ink}; --foreground: ${ink}; --card: rgb(250, 248, 245); --border: ${ink}; --primary: ${tone}; --tone-blue-foreground: ${tone}; --tone-blue-surface: transparent; --tone-blue-border: ${tone}; } ${css}</style>${html}`);
          const anchor = d.querySelector<HTMLAnchorElement>('ul > li > a')!;
          const computed = d.defaultView!.getComputedStyle.bind(d.defaultView);
          expect(computed(anchor).color).toBe(ink);
          expect(computed(anchor.querySelector('span[aria-hidden="true"]')!).color).toBe(tone);
          const directory = d.querySelector('.oriz-landing-hero-directory') !== null;
          const panel = computed(d.querySelector('nav')!);
          expect(panel.borderTopWidth).toBe(directory ? '0px' : '4px');
          if (directory) {
            expect(panel.backgroundColor).not.toBe('rgb(250, 248, 245)');
            expect(computed(anchor).borderTopWidth).toBe('1px');
            expect(computed(anchor).borderTopStyle).toBe('solid');
            expect(computed(d.querySelector('ul')!).gridTemplateColumns).toBe('minmax(0, 1fr)');
            expect(computed(d.querySelector('.oriz-landing-description')!).maxWidth).toBe('40ch');
          } else {
            expect(panel.backgroundColor).toBe('rgb(250, 248, 245)');
          }
          const heading = d.querySelector('h1');
          if (heading) {
            expect(computed(heading).color).toBe(ink);
            expect(computed(heading.querySelector('span')!).color).toBe(tone);
          }
        }
      }
    }
  });
  it('empty or absent tasks do not create empty navigation, while summary remains independent', async () => {
    const minimal = { titleId: 'minimal', title: 'A landing' };
    for (const variant of [undefined, 'directory'] as const) {
      for (const tasks of [undefined, { label: 'Empty tasks', items: [], link: { label: 'Unused', href: '/unused/' } }]) {
        for (const summary of [undefined, { label: 'Still available', stats: [{ label: 'Live', value: 0 }] }]) {
          const props = { ...minimal, variant, tasks, summary };
          const outputs = [await astro(LandingHero, props), react(createElement(OrizLandingHero, props))];
          expect(firstShape(outputs[1], 'section')).toBe(firstShape(outputs[0], 'section'));
          for (const html of outputs) {
            const d = doc(html);
            expect(d.querySelector('nav')).toBeNull();
            expect(d.querySelector('a')).toBeNull();
            expect(d.querySelectorAll('aside')).toHaveLength(summary ? 1 : 0);
          }
        }
      }
    }
    const empty = { label: 'Empty', items: [] };
    for (const html of [await astro(TaskPanel, empty), react(createElement(OrizTaskPanel, empty))]) {
      expect(doc(html).querySelector('nav, h2, ul')).toBeNull();
    }
  });
  it('LandingHero preserves its heading association, actions and labelled summary', async () => {
    const props: LandingHeroProps = {
      titleId: 'landing-title', title: 'Everyday tasks.', titleAccent: 'Made simpler.', eyebrow: 'Start here',
      description: 'Useful tools and guides.',
      actions: [
        { label: 'Tools', href: '/tools/', arrow: 'right' },
        { label: 'Source', href: 'https://example.invalid/source', variant: 'secondary' },
      ],
      summary: {
        label: 'Explore the collection', stats: [{ label: 'Live tools', value: 0 }, { label: 'Categories', value: '18' }],
        link: { label: 'Browse categories', href: '#categories', arrow: 'down' },
      },
    };
    const a = await astro(LandingHero, props);
    const r = react(createElement(OrizLandingHero, props));
    expect(firstShape(r, 'section')).toBe(firstShape(a, 'section'));
    const d = doc(a);
    expect(d.querySelector('section')?.getAttribute('aria-labelledby')).toBe('landing-title');
    expect(d.querySelector('h1#landing-title')?.textContent).toBe('Everyday tasks. Made simpler.');
    expect(d.querySelector('aside[aria-label="Explore the collection"] dt')?.textContent).toBe('Live tools');
    expect(d.querySelector('aside dd')?.textContent).toBe('0');
    expect(d.querySelector('a[href="#categories"]')?.hasAttribute('target')).toBe(false);
    expect(d.querySelector('a[href="https://example.invalid/source"]')?.getAttribute('rel')).toBe('noopener noreferrer');
    const minimal = { titleId: 'simple-title', title: 'Simple landing' };
    expect(firstShape(react(createElement(OrizLandingHero, minimal)), 'section')).toBe(
      firstShape(await astro(LandingHero, minimal), 'section'),
    );
  });
  it('external primary actions inherit their foreground in light and dark themes', async () => {
    const props: LandingHeroProps = {
      titleId: 'external-title', title: 'External destination',
      actions: [{ label: 'Visit source', href: 'https://example.invalid/source' }],
    };
    const css = readFileSync(new URL(import.meta.resolve('@chirag127/oriz-theme/shell.css')), 'utf8');
    const outputs = [await astro(LandingHero, props), react(createElement(OrizLandingHero, props))];
    expect(firstShape(outputs[1], 'section')).toBe(firstShape(outputs[0], 'section'));
    for (const html of outputs) {
      for (const [background, foreground] of [['rgb(109, 40, 217)', 'rgb(255, 255, 255)'], ['rgb(196, 161, 255)', 'rgb(37, 16, 63)']]) {
        const d = doc(`<style>:root { --primary: ${background}; --primary-foreground: ${foreground}; } .text-primary { color: var(--primary); } ${css}</style>${html}`);
        const action = d.querySelector<HTMLAnchorElement>('.oriz-landing-action-primary')!;
        const icon = action.querySelector<SVGElement>('svg.lucide-external-link')!;
        const computed = d.defaultView!.getComputedStyle.bind(d.defaultView);
        expect(computed(action).color).toBe(foreground);
        expect(computed(icon).color).toBe(computed(action).color);
        expect(computed(icon).color).not.toBe(computed(action).backgroundColor);
        expect(action.getAttribute('target')).toBe('_blank');
        expect(action.getAttribute('rel')).toBe('noopener noreferrer');
        expect(icon.getAttribute('aria-hidden')).toBe('true');
        expect(action.querySelector('.sr-only')?.textContent).toBe('(opens in a new tab)');
      }
    }
  });
  it('SectionHeading keeps anchor IDs and external overrides without adding another h1', async () => {
    const props: SectionHeadingProps = {
      id: 'categories', title: 'Find your corner', eyebrow: 'The collection', description: 'Choose a topic.',
      link: { label: 'All topics', href: 'https://example.invalid/topics', external: false, arrow: 'right' },
    };
    const a = await astro(SectionHeading, props);
    const r = react(createElement(OrizSectionHeading, props));
    expect(firstShape(r, '.oriz-section-heading')).toBe(firstShape(a, '.oriz-section-heading'));
    const d = doc(a);
    expect(d.querySelector('h2#categories')?.textContent).toBe('Find your corner');
    expect(d.querySelector('h1')).toBeNull();
    expect(d.querySelector('a')?.hasAttribute('target')).toBe(false);
  });
  it('StatPanel renders zero values and explicitly external internal links identically', async () => {
    const props: StatPanelProps = {
      label: 'Collection summary', eyebrow: 'Explore', description: 'Updated counts.',
      stats: [{ label: 'Live', value: 0 }], link: { label: 'Open directory', href: '/directory/', external: true },
    };
    const a = await astro(StatPanel, props);
    const r = react(createElement(OrizStatPanel, props));
    expect(firstShape(r, 'aside')).toBe(firstShape(a, 'aside'));
    const d = doc(a);
    expect(d.querySelector('dt')?.textContent).toBe('Live');
    expect(d.querySelector('dd')?.textContent).toBe('0');
    expect(d.querySelector('a')?.getAttribute('target')).toBe('_blank');
    expect(d.querySelector('a .sr-only')?.textContent).toBe('(opens in a new tab)');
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

