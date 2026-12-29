import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-192.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['**/pdf*', '**/*latin-ext*'] },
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
