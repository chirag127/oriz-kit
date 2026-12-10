// `prepare` script: installs the lefthook Git hooks locally. Skips cleanly in CI or outside a Git checkout.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
if (process.env.CI) {
  console.log('CI detected; skipping lefthook install.');
  process.exit(0);
}
if (!existsSync(join(root, '.git'))) {
  console.log('No .git found; skipping lefthook install.');
  process.exit(0);
}
// One command string: pnpm is a .cmd shim on Windows, so it needs a shell, and the shell gets no args array.
const result = spawnSync('pnpm exec lefthook install', { cwd: root, stdio: 'inherit', shell: true });
if (result.error || result.status !== 0) {
  console.warn('lefthook install failed; Git hooks are not installed. Run `pnpm exec lefthook install` later.');
}
