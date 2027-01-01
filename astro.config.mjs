// @ts-check
import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// The full-size pictures only open in a viewer, so the sitemap tells image search about them.
const read = (/** @type {string} */ name) => JSON.parse(readFileSync(new URL(`./src/data/${name}.json`, import.meta.url), 'utf8'));
/** @type {Record<string, string[]>} */
const pictures = {
  '/art/': read('snoopyPhotos').map((/** @type {{ src: string }} */ { src }) => src),
  '/coffee/': Object.keys(read('latte-discs')).map((name) => `/images/coffee/${name}.webp`),
};

// `site` is required for the sitemap integration and for absolute canonical /
// Open Graph URLs in Layout.astro. Custom domain went live 2026-07-26, and
// every public URL should be the real one. The only other place the host
// is written down is public/robots.txt.
// https://astro.build/config
export default defineConfig({
  site: 'https://tommuncie.com',
  integrations: [
    // Theo's room is meant to be stumbled on, and the next Moon Lander isn't finished, so both stay off the map.
    sitemap({
      filter: (page) => !/\/(theo|game\/next)\/?$/.test(page),
      serialize: (item) => ({ ...item, img: pictures[new URL(item.url).pathname]?.map((src) => ({ url: new URL(src, item.url).href })) }),
    }),
  ],
  vite: {
    plugins: [tailwindcss()]
  }
});
