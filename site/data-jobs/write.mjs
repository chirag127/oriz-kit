// Shared writer: versioned JSON, keeps the last good file on any failure.
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export async function run(name, out, fn) {
  try {
    const { source_url, as_of, items, seed = false } = await fn();
    if (!Array.isArray(items) || items.length === 0) throw new Error('no items parsed');
    const doc = {
      version: 1,
      dataset: name,
      source_url,
      fetched_at: new Date().toISOString(),
      as_of,
      seed,
      count: items.length,
      items,
    };
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(`${out}.tmp`, `${JSON.stringify(doc)}\n`);
    renameSync(`${out}.tmp`, out);
    console.log(`${name}: wrote ${items.length} items, as_of ${as_of}`);
  } catch (e) {
    console.error(`${name}: FAILED (${e.message}); ${existsSync(out) ? 'kept last good file' : 'no previous file'}`);
    process.exitCode = 0; // last good file stays; job does not commit a broken file
  }
}
