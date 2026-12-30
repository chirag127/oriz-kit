import { fileURLToPath } from 'node:url';
import { getViteConfig } from 'astro/config';
export default getViteConfig({
  resolve: { alias: { 'vitest-environment-ssr-dom': fileURLToPath(new URL('./test/ssr-dom-environment.js', import.meta.url)) } },
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
