import { defineConfig } from 'vitest/config';

// Root tests cover the repo scripts only; each package runs its own Vitest config.
export default defineConfig({
  test: {
    include: ['scripts/**/*.test.ts'],
    environment: 'node',
  },
});
