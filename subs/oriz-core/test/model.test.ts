import { describe, expect, it } from 'vitest';
import { footerColumns, headerModel, isExternalHref, isCurrentPath, normalizePathPrefix, sidebarChildren, sidebarSections, withPathPrefix } from '../src/index.js';

describe('site-neutral shell policies', () => {
  it('preserves the supplied identity unless a section is supplied', () => {
    expect(headerModel({ name: 'Oriz Tools', homeHref: '/' }).sectionLabel).toBe('Oriz Tools');
    expect(headerModel({ name: 'Example', homeHref: '/', section: 'Tools' }).sectionLabel).toBe('Tools');
  });
  it('does not inject home or legal destinations', () => {
    expect(footerColumns({ name: 'Example', blurb: '' })).toEqual([]);
  });
  it('merges duplicate columns and destinations with caller-owned home and legal links', () => {
    expect(footerColumns({ name: 'Example', blurb: '', home: { label: 'Example home', href: 'https://example.test/' }, legal: [{ label: 'Privacy', href: '/privacy/' }], legalBase: 'https://example.test', sectionTitle: 'More', links: [{ label: 'About', href: '/about/' }], more: [{ label: 'Duplicate', href: '/about' }] })).toEqual([
      { title: 'More', items: [{ label: 'Example home', href: 'https://example.test/' }, { label: 'About', href: '/about/' }] },
      { title: 'Legal', items: [{ label: 'Privacy', href: 'https://example.test/privacy/' }] },
    ]);
  });
  it('uses the current host, not an Oriz domain exemption', () => {
    expect(isExternalHref('https://oriz.in/')).toBe(true);
    expect(isExternalHref('https://tools.oriz.in/')).toBe(true);
    expect(isExternalHref('https://example.test/', undefined, 'example.test')).toBe(false);
    expect(isExternalHref('//other.test/', undefined, 'example.test')).toBe(true);
    expect(isExternalHref('/local/')).toBe(false);
    expect(isExternalHref('https://other.test/', false)).toBe(false);
  });
  it('normalizes prefixes without applying them twice', () => {
    expect(normalizePathPrefix('//shop//')).toBe('/shop');
    expect(withPathPrefix('/tools/', '/shop/')).toBe('/shop/tools/');
    expect(withPathPrefix('/shop/tools/', '/shop')).toBe('/shop/tools/');
    expect(isCurrentPath('/tools/?x=1', '/tools/#top')).toBe(true);
  });
  it('opens sidebar children and containing groups only for their current pages', () => {
    const item = { label: 'Tools', href: '/tools/', items: [{ label: 'Text', href: '/tools/text/' }] };
    expect(sidebarChildren(item, '/tools/text/')).toEqual(item.items);
    expect(sidebarChildren(item, '/other/')).toEqual([]);
    expect(sidebarSections({ groups: [{ label: 'Tools', collapsible: true, items: [item] }] }, '/tools/text/')[0].open).toBe(true);
  });
});
