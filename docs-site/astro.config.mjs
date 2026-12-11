import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { AstroPWAIntegration } from '@vite-pwa/astro';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://oriz.in',
  base: '/docs',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    react(),
    AstroPWAIntegration({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Oriz Docs',
        short_name: 'Oriz Docs',
        id: '/docs/',
        start_url: '/docs/',
        scope: '/docs/',
        display: 'standalone',
        lang: 'en',
        description: 'Documentation for the oriz.in GitHub JSON data API.',
        background_color: '#ffffff',
        theme_color: '#171717',
        icons: [
          { src: '/docs/icons/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/docs/icons/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/docs/icons/pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      generateSW: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: { cacheName: 'oriz-docs-pages', networkTimeoutSeconds: 3, expiration: { maxEntries: 50 } },
          },
        ],
      },
      experimental: { directoryAndTrailingSlashHandler: true },
    }),
  ],
  vite: { plugins: [tailwindcss()], build: { sourcemap: false } },
});
