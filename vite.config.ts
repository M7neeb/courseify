import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

// base './' lets the built app work from a GitHub Pages sub-path (user.github.io/courseify/).
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        // The interface texts get a file of their own: the main file stays under the 2 MB that the
        // offline cache takes per file, and a release that only changes code doesn't reload them. The same goes
        // for the IQ puzzles.
        manualChunks: (id) => (/\/src\/i18n\/\w+\.json$/.test(id) ? 'texts' : id.endsWith('/assets/iq/bank.json') ? 'iq-puzzles' : undefined)
      }
    }
  },
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      // Fonts (the chess pieces among them) and the course chunks must work offline too.
      // The chess engine (7 MB) is too big to download with the app; it is kept once first used.
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,wav}'],
        // Python (12 MB) is only downloaded by people who run Python code, then kept.
        // The start-up pictures are fetched by iOS once, when the app is added to the home screen.
        globIgnores: ['**/pyodide/**', '**/splash/**'],
        runtimeCaching: [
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
