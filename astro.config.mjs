// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// `site` is required for the sitemap integration and for absolute canonical /
// Open Graph URLs in Layout.astro. Custom domain went live 2026-07-26, and
// every public URL should be the real one. The only other place the host
// is written down is public/robots.txt.
// https://astro.build/config
export default defineConfig({
  site: 'https://tommuncie.com',
  integrations: [
    // Porchlight is meant to be stumbled on, so it stays off the map.
    sitemap({ filter: (page) => !page.includes('/porchlight') }),
  ],
  vite: {
    plugins: [tailwindcss()]
  }
});
