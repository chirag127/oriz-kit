import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buttonVariants, cn, LEGAL_LINKS } from '../src/index.js';

describe('oriz-shell', () => {
  it('merges classes like oriz-pdf cn()', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
  });
  it('keeps the shadcn button variants', () => {
    expect(buttonVariants({ variant: 'ghost', size: 'sm' })).toContain('hover:bg-muted');
  });
  it('links to root /legal/ pages', () => {
    expect(LEGAL_LINKS.every((l) => l.href.startsWith('/legal/'))).toBe(true);
  });
  it('Footer uses LEGAL_LINKS', () => {
    const footer = readFileSync(new URL('../src/astro/Footer.astro', import.meta.url), 'utf8');
    expect(footer).toContain('LEGAL_LINKS');
  });
});
