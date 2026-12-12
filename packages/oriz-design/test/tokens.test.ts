import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/globals.css', import.meta.url), 'utf8');

describe('oriz-design globals.css', () => {
  it('imports Tailwind, tw-animate and the shadcn base', () => {
    expect(css).toContain('@import "tailwindcss";');
    expect(css).toContain('@import "tw-animate-css";');
    expect(css).toContain('@import "shadcn/tailwind.css";');
  });
  it('keeps the oriz-pdf neutral light and dark tokens', () => {
    expect(css).toContain('--primary: oklch(0.205 0 0);');
    expect(css).toContain('--radius: 0.625rem;');
    expect(css).toMatch(/\.dark \{[^}]*--background: oklch\(0\.145 0 0\);/);
  });
});

describe('oriz-design owner rules', () => {
  it('sets 18px reading text', () => {
    expect(css).toMatch(/\.oriz-reading \{[^}]*font-size: 1\.125rem;/);
  });
  it('raises dark muted text contrast', () => {
    expect(css).toMatch(/\.dark \{[^}]*--muted-foreground: oklch\(0\.8 0 0\);/);
  });
});
