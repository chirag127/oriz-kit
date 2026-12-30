import { describe, expect, it } from 'vitest';
import {
  groupOpenStates,
  hasNavLinks,
  isActiveHref,
  isExternalHref,
  isGroupActive,
  isSectionActive,
  type NavGroup,
  normalizePath,
  ORIZ_SECTIONS,
  ORIZ_SETTINGS_HREF,
  orizSections,
  orizSettingsHref,
} from '../src/nav.js';

describe('nav helpers', () => {
  it('normalizes paths consistently', () => {
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('/pdf')).toBe('/pdf/');
    expect(normalizePath('/pdf/merge/?a=1#top')).toBe('/pdf/merge/');
    expect(normalizePath('pdf//merge/index.html')).toBe('/pdf/merge/');
    expect(normalizePath('/rss.xml')).toBe('/rss.xml');
  });

  it('detects external links and never marks them active', () => {
    expect(isExternalHref('https://oriz.in/pdf/')).toBe(true);
    expect(isExternalHref('mailto:hello@example.com')).toBe(true);
    expect(isExternalHref('//cdn.example.com/a')).toBe(true);
    expect(isExternalHref('/pdf/')).toBe(false);
    expect(isActiveHref('https://oriz.in/pdf/', '/pdf/')).toBe(false);
  });

  it('matches active links regardless of trailing slash or query string', () => {
    expect(isActiveHref('/pdf/merge', '/pdf/merge/')).toBe(true);
    expect(isActiveHref('/pdf/merge/', '/pdf/merge?tab=1')).toBe(true);
    expect(isActiveHref('/pdf/split/', '/pdf/merge/')).toBe(false);
  });

  it('opens only the active group and defaultOpen groups', () => {
    const groups: NavGroup[] = [
      {
        title: 'PDF',
        hub: { title: 'All PDF tools', href: '/pdf/' },
        items: [
          { title: 'Merge PDF', href: '/pdf/merge/' },
          { title: 'Split PDF', href: '/pdf/split/' },
        ],
      },
      {
        title: 'Images',
        hub: { title: 'All Image tools', href: '/images/' },
        items: [{ title: 'Resize', href: '/images/resize/' }],
      },
      {
        title: 'Pinned',
        defaultOpen: true,
        items: [{ title: 'Home', href: '/' }],
      },
    ];

    expect(isGroupActive(groups[0] as NavGroup, '/pdf/compress/')).toBe(true);
    expect(isGroupActive(groups[1] as NavGroup, '/pdf/compress/')).toBe(false);
    expect(groupOpenStates(groups, '/pdf/compress/')).toEqual([true, false, true]);
    expect(groupOpenStates(groups, '/images/resize/')).toEqual([false, true, true]);
  });

  it('builds the oriz.in header sections and marks a section active for pages below it', () => {
    expect(ORIZ_SECTIONS.map((s) => s.title)).toEqual(['Tools', 'Blog', 'Data', 'Cards', 'Help']);
    expect(ORIZ_SECTIONS.some((s) => s.title === 'AI')).toBe(false);
    expect(ORIZ_SECTIONS[0]?.href).toBe('https://oriz.in/tools/');
    expect(orizSections('').map((s) => s.href)).toEqual(['/tools/', '/blog/', '/data/', '/cards/', '/help/']);
    expect(orizSections('https://example.com/')[1]?.href).toBe('https://example.com/blog/');
    expect(ORIZ_SETTINGS_HREF).toBe('https://oriz.in/settings/');
    expect(orizSettingsHref('')).toBe('/settings/');
    expect(orizSettingsHref('https://example.com/')).toBe('https://example.com/settings/');

    expect(isSectionActive('/blog/', '/blog/some-post/')).toBe(true);
    expect(isSectionActive('/blog/', '/blogroll/')).toBe(false);
    expect(isSectionActive('/', '/blog/')).toBe(false);
    expect(isSectionActive('/', '/')).toBe(true);
    expect(isSectionActive('https://oriz.in/blog/', '/blog/')).toBe(false);
  });

  it('detects whether a nav config has any links', () => {
    expect(hasNavLinks(undefined)).toBe(false);
    expect(hasNavLinks({})).toBe(false);
    expect(hasNavLinks({ label: 'Docs', items: [], groups: [], bottomItems: [] })).toBe(false);
    expect(hasNavLinks({ items: [{ title: 'Home', href: '/' }] })).toBe(true);
    expect(hasNavLinks({ groups: [{ title: 'PDF', items: [] }] })).toBe(true);
    expect(hasNavLinks({ bottomItems: [{ title: 'Help', href: '/help/' }] })).toBe(true);
  });
});
