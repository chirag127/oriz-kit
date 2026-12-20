import { getViteConfig } from 'astro/config';

// getViteConfig lets Vitest import .astro files, so tests can render components with the Astro container API.
export default getViteConfig({ test: { include: ['test/**/*.test.ts'], environment: 'node' } });
