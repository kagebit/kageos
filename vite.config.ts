/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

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

export default defineConfig({
  plugins: [react(), csp()],
  // No data: URLs: small font files would otherwise be inlined, and the CSP only allows 'self'.
  build: { assetsInlineLimit: 0 },
  test: { include: ['test/**/*.test.{ts,tsx}'], environment: 'node' },
});
