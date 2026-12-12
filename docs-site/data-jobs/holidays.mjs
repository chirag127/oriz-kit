// Central government holidays. No machine-readable official feed exists, so
// this job republishes the reviewed seed list (marked seed: true) with dates.
import { readFileSync } from 'node:fs';
import { run } from './write.mjs';

const p = (f) => new URL(f, import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
run('holidays', p('../data/holidays.json'), async () => {
  const s = JSON.parse(readFileSync(p('./holidays-seed.json'), 'utf8'));
  return { source_url: s.source_url, as_of: s.as_of, items: s.items, seed: true };
});
