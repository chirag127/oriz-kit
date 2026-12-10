import { describe, expect, it, vi } from 'vitest';
import {
  createPagefindLoader,
  DEFAULT_PAGEFIND_PATH,
  type PagefindModule,
  pagefindUrl,
  stripTags,
  toSearchHit,
} from '../src/search/pagefind.js';

describe('pagefind loader and formatting', () => {
  it('builds bundle URLs with or without trailing slash', () => {
    expect(pagefindUrl()).toBe(`${DEFAULT_PAGEFIND_PATH}pagefind.js`);
    expect(pagefindUrl('/pdf/pagefind')).toBe('/pdf/pagefind/pagefind.js');
    expect(pagefindUrl('/pdf/pagefind/')).toBe('/pdf/pagefind/pagefind.js');
  });

  it('loads lazily, initializes once, and caches the module', async () => {
    const init = vi.fn();
    const fake: PagefindModule = {
      init,
      search: vi.fn(async () => ({ results: [] })),
      debouncedSearch: vi.fn(async () => ({ results: [] })),
    };
    const importer = vi.fn(async () => fake);

    const load = createPagefindLoader('/pagefind/', importer);
    expect(importer).not.toHaveBeenCalled();

    const first = await load();
    const second = await load();

    expect(first).toBe(fake);
    expect(second).toBe(fake);
    expect(importer).toHaveBeenCalledTimes(1);
    expect(importer).toHaveBeenCalledWith('/pagefind/pagefind.js');
    expect(init).toHaveBeenCalledTimes(1);
  });

  it('does not cache failed imports and rejects invalid modules', async () => {
    const fake: PagefindModule = {
      search: vi.fn(async () => ({ results: [] })),
      debouncedSearch: vi.fn(async () => ({ results: [] })),
    };
    const importer = vi
      .fn()
      .mockRejectedValueOnce(new Error('404'))
      .mockResolvedValueOnce({ notPagefind: true })
      .mockResolvedValueOnce(fake);

    const load = createPagefindLoader('/pagefind/', importer);

    await expect(load()).rejects.toThrow('404');
    await expect(load()).rejects.toThrow('not a Pagefind bundle');
    await expect(load()).resolves.toBe(fake);
    expect(importer).toHaveBeenCalledTimes(3);
  });

  it('strips highlight tags and entities from excerpts', () => {
    expect(stripTags('Merge <mark>PDF</mark> &amp; split &lt;fast&gt;')).toBe('Merge PDF & split <fast>');
    expect(
      toSearchHit({
        url: '/pdf/merge/',
        excerpt: 'Combine <mark>files</mark>',
        meta: { title: 'Merge PDF' },
      }),
    ).toEqual({
      url: '/pdf/merge/',
      title: 'Merge PDF',
      excerpt: 'Combine files',
    });
    expect(toSearchHit({ url: '/pdf/split/', excerpt: '' })).toEqual({
      url: '/pdf/split/',
      title: '/pdf/split/',
      excerpt: '',
    });
  });
});
