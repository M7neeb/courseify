import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

// base './' lets the built app work from a GitHub Pages sub-path (user.github.io/courseify/).
export default defineConfig({
  base: './',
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
            // Lesson clips the learner saved for offline use (see core/offlineVideo.ts). Only whole
            // files are kept: the 206 answers a playing video gets are passed through untouched,
            // and a saved file answers those seek requests itself.
            urlPattern: ({ url }) => url.pathname.includes('/videos/') && url.pathname.endsWith('.mp4'),
            handler: 'CacheFirst',
            options: { cacheName: 'videos', rangeRequests: true, cacheableResponse: { statuses: [200] } }
          },
          {
            // Posters and subtitles are small: kept as they are seen, refreshed when they change.
            urlPattern: ({ url }) => url.pathname.includes('/videos/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'videos', cacheableResponse: { statuses: [200] } }
          },
          {
            urlPattern: ({ url }) => url.pathname.endsWith('.wasm') || url.pathname.endsWith('/sql/sql-worker.js'),
            handler: 'CacheFirst',
            options: { cacheName: 'chess-engine', expiration: { maxEntries: 4 } }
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
