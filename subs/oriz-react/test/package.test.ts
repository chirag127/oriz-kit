import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import Header from '@chirag127/oriz-astro/Header.astro';
import PageFrame from '@chirag127/oriz-astro/PageFrame.astro';
import TaskPanel from '@chirag127/oriz-astro/TaskPanel.astro';
import { filterPalette } from '@chirag127/oriz-browser';
import { headerModel, type HeaderProps } from '@chirag127/oriz-core';
import * as shellClasses from '@chirag127/oriz-core/classes';
import { OrizHeader, OrizLandingHero, OrizPageFrame, OrizSectionHeading, OrizStatPanel, OrizTaskPanel } from '@chirag127/oriz-react';
import { Button } from '@chirag127/oriz-ui/button';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { astro, bodyDoc } from './helpers.js';

const root = new URL('../', import.meta.url);

describe('package consumer', () => {
  it('ships all export targets and their local runtime imports', () => {
    // Check the explicit package allowlist without recursively invoking pack from prepack.
    // Check actual tarball membership separately after packing.
    const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as {
      files: string[];
      exports: Record<string, string | Record<string, string>>;
    };
    const files = new Set(['package.json']);
    for (const path of manifest.files) {
      const url = new URL(path, root);
      expect(existsSync(url), path).toBe(true);
      if (path === 'dist' || path.startsWith('src/')) {
        for (const file of readdirSync(url, { recursive: true, withFileTypes: true })) {
          if (file.isFile()) {
            files.add(relative(fileURLToPath(root), join(file.parentPath, file.name)).replaceAll('\\', '/'));
          }
        }
      } else files.add(path);
    }
    for (const target of Object.values(manifest.exports).flatMap((value) =>
      typeof value === 'string' ? [value] : Object.values(value),
    )) {
      const path = target.replace(/^\.\//, '');
      if (path.includes('*')) {
        const [prefix, suffix] = path.split('*');
        expect([...files].some((file) => file.startsWith(prefix!) && file.endsWith(suffix!)), target).toBe(true);
      } else {
        expect(files.has(path), target).toBe(true);
      }
    }
    // Astro ships as source and imports compiled JS as well as private Astro helpers.
    for (const path of files) {
      if (!/\.(?:astro|js)$/.test(path)) continue;
      const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
      const imports = source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.[^'"]+)['"]/g);
      for (const [, specifier] of imports) {
        const dependency = posix.normalize(posix.join(posix.dirname(path), specifier!));
        expect(files.has(dependency), `${path} imports ${dependency}`).toBe(true);
      }
    }
    expect(files.has('dist/header.js')).toBe(true);
  });

  it('loads compiled public entry points without a source alias', () => {
    expect(filterPalette(['Text tools', 'Calculators'], 'text')).toEqual([0]);
    expect(shellClasses.header.search).toContain('focus-visible:ring-3');
    expect(typeof OrizPageFrame).toBe('function');
    expect(typeof OrizLandingHero).toBe('function');
    expect(typeof OrizSectionHeading).toBe('function');
    expect(typeof OrizStatPanel).toBe('function');
    expect(typeof Button).toBe('function');
  });

  it('renders grouped destinations and search hints through compiled public header exports', async () => {
    const props: HeaderProps = {
      name: 'Oriz', homeHref: '/', currentPath: '/tools/text/',
      nav: [{ label: 'Browse', items: [{ label: 'Text', href: '/tools/text/', description: 'Edit locally.' }] }],
      sidebar: { items: [{ label: 'Duplicate text', href: '/tools/text/' }] },
    };
    expect(headerModel(props).palette).toContainEqual({ label: 'Text', href: '/tools/text/', group: 'Browse', hint: 'Edit locally.' });
    for (const html of [await astro(Header, props), renderToStaticMarkup(createElement(OrizHeader, props))]) {
      const document = bodyDoc(html);
      expect(document.querySelectorAll('details[data-oriz-nav-group]')).toHaveLength(2);
      expect(document.querySelectorAll('a[aria-current="page"]')).toHaveLength(2);
      expect(document.querySelector('nav[aria-label="Sections"] details a')?.textContent).toContain('Edit locally.');
      expect(document.querySelectorAll('nav[aria-label="Sections (menu)"] a[href="/tools/text/"]')).toHaveLength(1);
    }
  });

  it('renders task navigation through both public package exports', async () => {
    const props = {
      label: 'Available tasks',
      items: [{ title: 'Clean text', description: 'Tidy a paragraph.', href: '/tools/text/' }],
      link: { label: 'Browse tasks', href: '/tools/' },
    };
    for (const html of [await astro(TaskPanel, props), renderToStaticMarkup(createElement(OrizTaskPanel, props))]) {
      const document = bodyDoc(html);
      const nav = document.querySelector('nav[aria-label="Available tasks"]')!;
      expect(nav.querySelector('ul > li > a')?.getAttribute('href')).toBe('/tools/text/');
      expect(nav.querySelector('ul > li > a')?.textContent).toContain('Tidy a paragraph.');
      expect(nav.querySelector('a[href="/tools/"]')?.textContent).toContain('Browse tasks');
    }
  });
  it('renders the exported Astro frame, including private navigation imports', async () => {
    const document = bodyDoc(await astro(PageFrame, {
      title: 'Package consumer',
      description: 'Synthetic local shell consumer.',
      siteName: 'Oriz Tools',
      siteUrl: 'https://example.invalid',
      header: {
        name: 'Oriz Tools',
        homeHref: '/tools/',
        nav: [{ label: 'Text tools', href: '/tools/text/' }],
      },
      sidebar: { items: [{ label: 'Text tools', href: '/tools/text/' }] },
      footer: { name: 'Oriz Tools', blurb: 'Local test.' },
    }));
    expect(document.querySelector('a[href="#main"]')?.textContent).toContain('Skip');
    expect(document.querySelector('main#main')).not.toBeNull();
    expect(document.querySelector('nav[aria-label="Sidebar"] a[aria-current="page"]')?.getAttribute('href'))
      .toBe('/tools/text/');
    expect(document.querySelector('nav[aria-label="Sections (menu)"] a[aria-current="page"]')?.getAttribute('href'))
      .toBe('/tools/text/');
  });
});
