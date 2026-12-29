import { existsSync, readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// `pnpm dev:https` uses a mkcert certificate from .cert/ when present (trusted by the iPhone,
// see README), else a throwaway self-signed one that only covers localhost
const cert = new URL('./.cert/cert.pem', import.meta.url);
const key = new URL('./.cert/key.pem', import.meta.url);
const trustedCert = existsSync(cert) && existsSync(key);

// GitHub Pages serves the site from /<repo>/
const base = process.env.BASE_PATH ?? '/meteo/';

// Pages can't send headers, so the CSP is a meta tag; dev is excluded (Vite injects inline scripts)
const CSP = [
  "default-src 'self'",
  "img-src 'self' data: https://vrijeme.hr",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const csp: Plugin = {
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
};

export default defineConfig(({ mode }) => ({
  root: 'app',
  base,
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 0,
  },
  server: mode === 'https' && trustedCert ? { https: { cert: readFileSync(cert), key: readFileSync(key) } } : undefined,
  plugins: [
    react(),
    tailwindcss(),
    csp,
    mode === 'https' && !trustedCert && basicSsl(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        name: 'Meteo',
        short_name: 'Meteo',
        description: 'Weather for Croatia from DHMZ (meteo.hr) data',
        lang: 'en',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        theme_color: '#C2E2F8',
        background_color: '#C2E2F8',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // PNG app icons are only fetched when installing, so they stay out of the precache
        globPatterns: ['**/*.{js,css,html,svg,json,txt}'],
        // Weather data is revalidated by the app itself (localStorage + no-cache fetch)
        globIgnores: ['data/**'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/data\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
}));
