import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Header from '@chirag127/oriz-astro/Header.astro';
import { OrizHeader } from '../src/header.js';
import type { HeaderProps } from '../src/model.js';
import { astro, classes, doc, firstShape, hrefs } from './helpers.js';

const props: HeaderProps = {
  name: 'Oriz', homeHref: '/', currentPath: '/tools/text/',
  nav: [
    { label: 'Home', href: '/' },
    { label: 'Tools', items: [{ label: 'Overview', href: '/tools/' }, { label: 'Text', href: '/tools/text/', description: 'Edit text locally.' }] },
    { label: 'Guides', items: [{ label: 'Guides overview', href: '/blog/' }, { label: 'Learning', href: '/blog/learn/' }] },
    { label: 'Explore', items: [{ label: 'Reading', href: '/read/' }] },
    { label: 'Help', href: '/help/' },
    { label: 'Empty', items: [] },
  ],
  tools: [{ label: 'Duplicate text', href: '/tools/text/' }, { label: 'Legacy', href: '/legacy/' }],
  sidebar: { groups: [{ label: 'Reading', collapsible: true, items: [{ label: 'Reading', href: '/read/' }, { label: 'Library', href: '/library/' }] }] },
};

describe('grouped header renderers', () => {
  it('renders identical native Astro and React disclosures, links, descriptions and current-section cues', async () => {
    const ah = await astro(Header, props);
    const rh = renderToStaticMarkup(createElement(OrizHeader, props));
    expect(firstShape(ah, 'header')).toBe(firstShape(rh, 'header'));
    for (const html of [ah, rh]) {
      const d = doc(html);
      const desktop = d.querySelector('nav[aria-label="Sections"]')!;
      const mobile = d.querySelector('nav[aria-label="Sections (menu)"]')!;
      expect(hrefs(desktop, ':scope > ul > li > a')).toEqual(['/', '/help/']);
      expect(desktop.querySelectorAll('details[data-oriz-nav-group]')).toHaveLength(4);
      expect(mobile.querySelectorAll('details[data-oriz-nav-group]')).toHaveLength(3);
      expect(hrefs(desktop, 'details a')).toEqual(['/tools/', '/tools/text/', '/blog/', '/blog/learn/', '/read/', '/legacy/']);
      expect(new Set(hrefs(mobile)).size).toBe(hrefs(mobile).length);
      expect(desktop.querySelector('a[href="/tools/text/"]')?.textContent).toContain('Edit text locally.');
      expect(desktop.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('/tools/text/');
      expect(desktop.querySelectorAll('summary[data-oriz-current="true"]')).toHaveLength(1);
      expect(classes(desktop.querySelector('summary[data-oriz-current="true"]'))).toContain('data-[oriz-current=true]:bg-muted');
      expect(mobile.querySelector('details[data-oriz-nav-group]')?.hasAttribute('open')).toBe(true);
      expect(d.querySelector('[role="menu"], [role="menubar"], [role="menuitem"]')).toBeNull();
      expect(d.querySelector('summary[tabindex], a[tabindex]')).toBeNull();
      expect(d.querySelectorAll('[data-oriz-palette-open]')).toHaveLength(1);
      expect(html).not.toContain('rounded-full');
    }
  });

  it('retains router links and prefix-aware current links inside desktop and mobile groups', async () => {
    const prefixed = {
      name: 'Oriz Shop', homeHref: '/shop/', currentPath: '/deals/', pathPrefix: '/shop',
      nav: [{ label: 'Browse', items: [{ label: 'Deals', href: '/shop/deals/' }, { label: 'External', href: 'https://example.invalid/' }] }],
    };
    const RouterLink = ({ children, ...rest }: { children?: ReactNode }) => createElement('a', { ...rest, 'data-router': '' }, children);
    const rd = doc(renderToStaticMarkup(createElement(OrizHeader, { ...prefixed, linkComponent: RouterLink, search: false })));
    expect(rd.querySelectorAll('a[data-router][aria-current="page"]')).toHaveLength(2);
    expect(rd.querySelectorAll('a[href="https://example.invalid/"][data-router]')).toHaveLength(0);
    expect(rd.querySelector('[data-oriz-palette-open]')).toBeNull();
    const ad = doc(await astro(Header, prefixed));
    expect(ad.querySelectorAll('a[aria-current="page"]')).toHaveLength(2);
    expect(ad.querySelector('summary[data-oriz-current="true"]')).not.toBeNull();
  });
});
