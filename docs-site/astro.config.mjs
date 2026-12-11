import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
export default defineConfig({
  site: 'https://oriz.in',
  base: '/docs/',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    starlight({
      title: 'oriz docs',
      customCss: ['./src/docs.css'],
      components: { Footer: './src/Footer.astro' },
      sidebar: [{ label: 'Data API', items: [{ autogenerate: { directory: 'api' } }] }],
    }),
  ],
});
