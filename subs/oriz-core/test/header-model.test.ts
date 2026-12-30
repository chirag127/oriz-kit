import { describe, expect, it } from 'vitest';
import { headerHrefs, headerModel, shellCurrentPath, type HeaderProps } from '../src/model.js';

const grouped: HeaderProps = {
  name: 'Oriz', homeHref: '/',
  nav: [
    { label: 'Home', href: '/' },
    { label: ' Tools ', items: [
      { label: 'Overview', href: '/tools/' },
      { label: 'Text', href: '/tools/text/', description: 'Work with text.' },
      { label: 'Duplicate text', href: '/tools/text' },
    ] },
    { label: 'tools', items: [{ label: 'Ignored duplicate group', href: '/ignored/' }] },
    { label: 'Empty', items: [] },
    { label: 'Also empty', items: [{ label: 'Duplicate overview', href: '/tools' }] },
    { label: 'Explore', items: [{ label: 'Tools duplicate', href: '/tools/' }, { label: 'Reading', href: '/read/' }] },
    { label: 'Help', href: '/help/' },
    { label: ' HELP ', href: '/duplicate-label/' },
    { label: 'Same destination', href: '/help' },
  ],
  sidebar: {
    items: [{ label: 'Overview duplicate', href: '/' }],
    groups: [{ label: 'Reading', collapsible: true, items: [
      { label: 'Reading duplicate', href: '/read/' },
      { label: 'Library', href: '/library/', items: [{ label: 'Book', href: '/library/book/' }] },
    ] }],
  },
  tools: [{ label: 'Text duplicate', href: '/tools/text/' }, { label: 'Legacy', href: '/legacy/' }],
  searchItems: [{ label: 'Duplicate search', href: '/tools/text' }, { label: 'Docs', href: '/docs/', hint: 'Learn more.' }],
};

describe('grouped header model', () => {
  it('normalizes top-level labels, drops empty groups and deduplicates destinations across navigation', () => {
    const m = headerModel(grouped);
    expect(m.nav.map((item) => item.label)).toEqual(['Home', 'Tools', 'Explore', 'Help', 'More tools']);
    expect(m.nav[1]).toEqual({ label: 'Tools', current: false, items: [
      { label: 'Overview', href: '/tools/' },
      { label: 'Text', href: '/tools/text/', description: 'Work with text.' },
    ] });
    expect(m.nav[2]).toEqual({ label: 'Explore', current: false, items: [{ label: 'Reading', href: '/read/' }] });
    expect(m.tools).toEqual([{ label: 'Legacy', href: '/legacy/' }]);
  });

  it('derives mobile destinations and palette hints from retained groups without duplicate URLs', () => {
    const m = headerModel(grouped, '/library/book/');
    const mobile = [...m.menuTop, ...m.menuSections.flatMap((s) => s.items.flatMap((i) => [i, ...(i.children ?? [])]))];
    const key = (href: string) => href.replace(/\/+$/, '') || '/';
    expect(new Set(mobile.map((i) => key(i.href))).size).toBe(mobile.length);
    expect(new Set(m.palette.map((i) => key(i.href))).size).toBe(m.palette.length);
    expect(mobile.map((i) => i.href)).toEqual(['/', '/help/', '/tools/', '/tools/text/', '/read/', '/library/', '/library/book/', '/legacy/']);
    expect(m.palette).toContainEqual({ label: 'Text', href: '/tools/text/', group: 'Tools', hint: 'Work with text.' });
    expect(m.palette).toContainEqual({ label: 'Docs', href: '/docs/', group: 'More', hint: 'Learn more.' });
    expect(m.palette.some((i) => i.href === '/ignored/')).toBe(false);
  });

  it('marks containing groups on deeper pages but not similar path prefixes', () => {
    for (const [path, active] of [['/tools/text/?mode=all', true], ['/tools/text/deeper/', true], ['/toolshed/', false]] as const) {
      const m = headerModel(grouped, path);
      expect(m.nav[1]).toHaveProperty('current', active);
      expect(m.menuSections[0]).toMatchObject({ current: active, open: active, collapsible: true });
    }
  });

  it('keeps legacy tools label fallback and empty optional groups working', () => {
    const m = headerModel({ name: 'Oriz', homeHref: '/', nav: [{ label: 'Tools', href: '/tools/' }, { label: 'Empty', items: [] }], toolsLabel: ' Tools ', tools: [{ label: 'Tool', href: '/tool/' }] });
    expect(m.toolsLabel).toBe('More tools');
    expect(m.nav[1]).toMatchObject({ label: 'More tools', items: [{ label: 'Tool', href: '/tool/' }] });
    expect(headerModel({ name: 'Oriz', homeHref: '/', nav: [{ label: 'Empty', items: [] }], tools: [] }).nav).toEqual([]);
  });

  it('resolves prefixed and legacy unprefixed grouped destinations through headerHrefs', () => {
    const props = { name: 'Oriz Shop', homeHref: '/shop/', nav: [{ label: 'Browse', items: [{ label: 'Deals', href: '/shop/deals/' }] }] };
    expect(shellCurrentPath(props, '/deals/', '/', '/shop', headerHrefs(props))).toBe('/shop/deals/');
    const plain = { ...props, nav: [{ label: 'Browse', items: [{ label: 'Deals', href: '/deals/' }] }] };
    expect(shellCurrentPath(plain, '/deals/', '/', '/shop', headerHrefs(plain))).toBe('/deals/');
  });
});
