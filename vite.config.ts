import { createHash } from 'node:crypto';
import { buildSync } from 'esbuild';
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

/** The reminders' part of the service worker, one plain file that the offline worker loads. */
const pushWorker = buildSync({ entryPoints: ['src/push/sw.ts'], bundle: true, format: 'iife', target: 'es2022', minify: true, write: false }).outputFiles[0]!.text;
const pushFile = `push-${createHash('sha256').update(pushWorker).digest('hex').slice(0, 8)}.js`;
const pushPlugin: Plugin = {
  name: 'push-worker',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: pushFile, source: pushWorker });
  }
};

// base './' lets the built app work from a GitHub Pages sub-path (user.github.io/courseify/).
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        // The interface texts get a file of their own: the main file stays under the 2 MB that the
        // offline cache takes per file, and a release that only changes code doesn't reload them. The same goes
        // for the IQ puzzles, and for the libraries, which hardly ever change.
        manualChunks: (id) => (/\/node_modules\/pdfjs-dist\//.test(id) ? 'pdf-reader' : /\/src\/i18n\/\w+\.json$/.test(id) ? 'texts' : id.endsWith('/assets/iq/bank.json') ? 'iq-puzzles' : /\/node_modules\/(katex|marked|dompurify|chess\.js|ts-fsrs|idb)\//.test(id) && !id.endsWith('.css') ? 'libraries' : undefined)
      }
    }
  },
  plugins: [
    svelte(),
    pushPlugin,
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      // Fonts (the chess pieces among them) and the course chunks must work offline too.
      // The chess engine (7 MB) is too big to download with the app; it is kept once first used.
      workbox: {
        importScripts: [pushFile],
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,wav}'],
        // Python (12 MB) is only downloaded by people who run Python code, then kept.
        // The start-up pictures are fetched by iOS once, when the app is added to the home screen.
        // The PDF reader (2 MB) is for people who read worksheets: downloaded with the first one, then kept.
        globIgnores: ['**/pyodide/**', '**/splash/**', '**/pdf-reader-*', '**/pdf.worker*'],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/assets\/pdf[.-]/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'pdf-reader', expiration: { maxEntries: 4 } }
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/pyodide/'),
            handler: 'CacheFirst',
            options: { cacheName: 'python', expiration: { maxEntries: 12 } }
          },
          {
            // Lesson clips the learner saved for offline use (see core/offlineVideo.ts), answered
            // from the cache, seek requests included. A clip that is not saved plays from a
            // "?stream" address that no rule here takes, so the browser fetches it itself.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/videos/') && /\.(mp4|webm|m4v)$/i.test(url.pathname) && !url.searchParams.has('stream'),
            handler: 'CacheFirst',
            options: { cacheName: 'videos', rangeRequests: true, cacheableResponse: { statuses: [200] } }
          },
          {
            // Posters and subtitles are small: kept as they are seen, refreshed when they change.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/videos/') && !/\.(mp4|webm|m4v)$/i.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'videos', cacheableResponse: { statuses: [200] } }
          },
          {
            urlPattern: ({ url }) => url.pathname.endsWith('.wasm') || url.pathname.endsWith('/sql/sql-worker.js'),
            handler: 'CacheFirst',
            options: { cacheName: 'chess-engine', expiration: { maxEntries: 4 } }
          },
          {
            // Pictures a learner picked from Wikimedia Commons, so a lesson still shows them offline.
            // Opaque responses (status 0) are kept too, since <img> loads them without CORS.
            urlPattern: ({ url }) => url.hostname === 'upload.wikimedia.org' || url.hostname === 'thumb.wikimedia.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'pictures',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 60, maxAgeSeconds: 90 * 24 * 60 * 60, purgeOnQuotaError: true }
            }
          }
        ]
      },
      manifest: {
        name: 'Courseify',
        short_name: 'Courseify',
        description: 'Free, offline-first courses on any topic, with mastery tracking and practice.',
        start_url: './',
        scope: './',
        display: 'standalone',
        // The first start opens dark in the Board theme; the splash screen matches it.
        background_color: '#302e2b',
        theme_color: '#1f1e1b',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ]
});
