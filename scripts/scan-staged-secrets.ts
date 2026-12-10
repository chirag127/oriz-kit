// Pre-commit secret scan (decision f8): runs betterleaks on the staged diff.
// Looks for %LOCALAPPDATA%/sec-tools/betterleaks/betterleaks.exe first, then `betterleaks` on PATH.
// Skips with a message when neither exists, so contributors without the tool can still commit.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const args = ['git', '--pre-commit', '--staged', '--redact', '--no-banner', '.'];
const candidates: string[] = [];
if (process.env.LOCALAPPDATA) {
  candidates.push(join(process.env.LOCALAPPDATA, 'sec-tools', 'betterleaks', 'betterleaks.exe'));
}

let binary = candidates.find((path) => existsSync(path));
if (!binary) {
  const probe = spawnSync('betterleaks', ['version'], { stdio: 'ignore' });
  if (!probe.error && probe.status === 0) binary = 'betterleaks';
}
if (!binary) {
  console.log('betterleaks not found (LOCALAPPDATA/sec-tools or PATH); skipping the staged secret scan.');
  process.exit(0);
}

const result = spawnSync(binary, args, { stdio: 'inherit' });
if (result.error) {
  console.error(`betterleaks failed to start: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
