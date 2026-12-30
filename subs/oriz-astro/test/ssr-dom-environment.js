import { builtinEnvironments } from 'vitest/runtime';

// Astro components need the server transform; the palette needs browser globals at import time.
export default {
  ...builtinEnvironments['happy-dom'],
  name: 'ssr-dom',
  viteEnvironment: 'ssr',
};
