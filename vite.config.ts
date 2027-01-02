import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { version } from './package.json'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'icon-192.png'],
      workbox: { importScripts: ['push-sw.js'], globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['**/pdf*', '**/*latin-ext*', 'art/**'],
        // collection art is fetched when first seen, then kept for offline use
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/art/') || url.pathname.includes('/storage/v1/object/public/avatars/'), handler: 'CacheFirst', options: { cacheName: 'art', expiration: { maxEntries: 420 } } },
        ],
      },
      manifest: {
        name: 'PokiPoki — Belajar Bahasa Jepang',
        short_name: 'PokiPoki',
        description: 'Flashcard FSRS, latihan, dan battle bahasa Jepang. Gratis selamanya.',
        lang: 'id',
        theme_color: '#0b0c0a',
        background_color: '#0b0c0a',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
