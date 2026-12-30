import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildStatic } from '../scripts/build-static.mjs';

const require = createRequire(import.meta.url);
const tones = ['violet', 'blue', 'emerald', 'amber', 'rose'];
const roles = ['surface', 'foreground', 'border'];

function toneTokens(stylesheet: string, selector: string): Record<string, string> {
  const start = stylesheet.indexOf(`${selector} {`);
  const block = stylesheet.slice(start, stylesheet.indexOf('}', start));
  return Object.fromEntries(
    [...block.matchAll(/--(tone-[\w-]+):\s*(#[\da-f]{6});/gi)].map((match) => [match[1], match[2]]),
  );
}

describe('browser-ready static stylesheet', () => {
  let css: string;
  let source: string;
  beforeAll(async () => {
    [css, source] = await Promise.all([
      buildStatic(),
      readFile(new URL('../src/globals.css', import.meta.url), 'utf8'),
    ]);
  });

  it('compiles locally without unresolved imports or Tailwind directives', () => {
    expect(css).not.toMatch(/@(import|apply|theme|custom-variant|source|utility|tailwind)\b/);
    expect(css).not.toMatch(/url\(\s*["']?https?:/);
    expect(Buffer.byteLength(css)).toBeLessThan(32_000);
  });

  it.each([':root', '.dark'])('preserves every %s tone triplet without utility candidates', (selector) => {
    const expected = toneTokens(source, selector);
    const actual = toneTokens(css, selector);
    for (const tone of tones) {
      for (const role of roles) {
        const token = `tone-${tone}-${role}`;
        expect(expected[token]).toMatch(/^#[\da-f]{6}$/i);
        expect(actual[token]).toBe(expected[token]);
      }
    }
  });

  it('ships the generated browser asset through the package export', async () => {
    const exported = require.resolve('@chirag127/oriz-theme/static.css');
    expect(await readFile(exported, 'utf8')).toBe(css);
  });
});
