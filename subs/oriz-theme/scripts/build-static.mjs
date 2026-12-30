import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import enhancedResolve from 'enhanced-resolve';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compile } from 'tailwindcss';

const source = fileURLToPath(new URL('../src/static.css', import.meta.url));
const resolveStylesheet = promisify(enhancedResolve.create({
  conditionNames: ['style'],
  extensions: ['.css'],
  mainFields: ['style'],
  mainFiles: ['index'],
}));

export async function buildStatic() {
  const compiler = await compile(await readFile(source, 'utf8'), {
    from: source,
    async loadStylesheet(id, base) {
      const directory = base || dirname(source);
      // Resolve public CSS exports, including packages with style-only conditions.
      const path = await resolveStylesheet(directory, id);
      return { path, base: dirname(path), content: await readFile(path, 'utf8') };
    },
  });
  // Deliberately no scanner or candidates: native elements, not a utility catalogue.
  return `/* Generated from @chirag127/oriz-theme/src/static.css; do not edit vendor copies. */\n${compiler.build([])}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const css = await buildStatic();
  const target = new URL('../dist/static.css', import.meta.url);
  await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
  await writeFile(target, css);
  console.log(`Built dist/static.css (${Buffer.byteLength(css)} bytes)`);
}
