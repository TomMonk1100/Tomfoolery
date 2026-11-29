// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// `site` is required for the sitemap integration and for absolute canonical /
// Open Graph URLs in Layout.astro. Custom domain went live 2026-07-26; the
// netlify.app subdomain still resolves and is what Netlify serves internally,
// but every public URL should be the real one. The only other place the host
// is written down is public/robots.txt.
// https://astro.build/config
export default defineConfig({
  site: 'https://tommuncie.com',
  // The family-history section is password-gated and must never be indexed:
  // keep its URLs out of the sitemap entirely.
  integrations: [
    sitemap({
      filter: (page) => {
        const { pathname } = new URL(page);
        if (pathname === "/family" || pathname.startsWith("/family/")) return false;
        if (pathname === "/game-next/" || pathname === "/game-legacy/") return false;
        return true;
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()]
  }
});
