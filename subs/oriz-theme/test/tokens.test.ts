import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/globals.css', import.meta.url), 'utf8');

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi)].map((match) => [match[1], match[2]]),
  );
}

function luminance(hex: string): number {
  const rgb = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

function contrast(a: string, b: string): number {
  const lightness = [luminance(a), luminance(b)];
  return (Math.max(...lightness) + 0.05) / (Math.min(...lightness) + 0.05);
}

describe('oriz-theme globals.css', () => {
  it('imports Tailwind, tw-animate and the shadcn base', () => {
    expect(css).toContain('@import "tailwindcss";');
    expect(css).toContain('@import "tw-animate-css";');
    expect(css).toContain('@import "shadcn/tailwind.css";');
  });
  it('preserves the shared corner radius', () => {
    expect(css).toContain('--radius: 0.625rem;');
  });
});

describe('oriz-theme owner rules', () => {
  it('uses browser-relative reading text with comfortable line spacing', () => {
    expect(css).toMatch(/\.oriz-reading \{[^}]*font-size: 1rem;/);
    const reading = css.match(/\.oriz-reading \{([^}]*)\}/)?.[1] ?? '';
    const lineHeight = reading.match(/line-height:\s*([\d.]+);/)?.[1];
    expect(Number(lineHeight)).toBeGreaterThanOrEqual(1.65);
  });
});

describe.each([':root', '.dark'])('%s theme readability', (selector) => {
  const theme = tokens(selector);
  it.each([
    ['foreground', 'background'],
    ['card-foreground', 'card'],
    ['popover-foreground', 'popover'],
    ['primary-foreground', 'primary'],
    ['secondary-foreground', 'secondary'],
    ['muted-foreground', 'muted'],
    ['muted-foreground', 'background'],
    ['muted-foreground', 'card'],
    ['muted-foreground', 'popover'],
    ['muted-foreground', 'secondary'],
    ['accent-foreground', 'accent'],
    ['primary', 'background'],
    ['primary', 'card'],
    ['primary', 'popover'],
    ['primary', 'secondary'],
    ['primary', 'muted'],
    ['primary', 'accent'],
    ['muted-foreground', 'accent'],
    ['destructive', 'background'],
    ['destructive', 'card'],
  ])('keeps %s readable on %s', (foreground, background) => {
    expect(contrast(theme[foreground], theme[background])).toBeGreaterThanOrEqual(4.5);
  });
  it.each([
    ['ring', 'background'],
    ['ring', 'card'],
    ['ring', 'popover'],
    ['ring', 'secondary'],
    ['ring', 'muted'],
    ['ring', 'accent'],
    ['input', 'background'],
    ['input', 'card'],
    ['input', 'popover'],
    ['input', 'secondary'],
    ['input', 'muted'],
    ['input', 'accent'],
  ])('keeps %s distinguishable against %s', (indicator, background) => {
    expect(contrast(theme[indicator], theme[background])).toBeGreaterThanOrEqual(3);
  });

  describe.each(['violet', 'blue', 'emerald', 'amber', 'rose'])('%s tone', (tone) => {
    const surface = theme[`tone-${tone}-surface`];
    const foreground = theme[`tone-${tone}-foreground`];
    const border = theme[`tone-${tone}-border`];

    it('keeps normal text readable on its paired surface', () => {
      expect(contrast(foreground, surface)).toBeGreaterThanOrEqual(4.5);
    });
    it('keeps its meaningful border distinguishable from its surface', () => {
      expect(contrast(border, surface)).toBeGreaterThanOrEqual(3);
    });
    it.each(['background', 'card', 'popover', 'muted', 'secondary', 'accent'])(
      'keeps its border distinguishable from surrounding %s',
      (background) => {
        expect(contrast(border, theme[background])).toBeGreaterThanOrEqual(3);
      },
    );
    it('keeps the shared focus ring distinguishable from its surface', () => {
      expect(contrast(theme.ring, surface)).toBeGreaterThanOrEqual(3);
    });
  });
});
