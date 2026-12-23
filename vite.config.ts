/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import obfuscate from './scripts/obfuscate';

/** The production Content Security Policy. kageOS makes no network requests of its own: connect-src 'none'.
 *  Only in the build: the dev server needs an inline script and a websocket for hot reload. */
export const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "connect-src 'none'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const csp = (): Plugin => ({
  name: 'kageos-csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${CSP}">`),
});

const siteMeta = (): Plugin => ({
  name: 'kageos-site-meta',
  apply: 'build',
  transformIndexHtml: (html) => {
    const site = process.env.SITE_URL;
    if (!site) return html;
    const canonical = new URL('/', site).href;
    const social = new URL('/social.png', site).href;
    return html
      .replace('<meta property="og:image" content="/social.png">', `<meta property="og:image" content="${social}">\n  <link rel="canonical" href="${canonical}">`);
  },
});

export default defineConfig({
  plugins: [react(), csp(), siteMeta(), obfuscate()],
  // No data: URLs (CSP allows 'self' only); split third-party code into vendor so obfuscate leaves it alone; no source maps.
  build: {
    assetsInlineLimit: 0,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: (id) => (id.includes('node_modules') ? 'vendor' : undefined),
      },
    },
  },
  test: { include: ['test/**/*.test.{ts,tsx}'], environment: 'node' },
});
