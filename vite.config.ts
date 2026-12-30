import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const iconSrc = (name: string) =>
  `/${name}?v=${createHash('sha256').update(readFileSync(`public/${name}`)).digest('hex').slice(0, 8)}`

export default defineConfig(({ mode }) => ({
  define: {
    'import.meta.env.FOLIO_VERSION': JSON.stringify(
      JSON.parse(readFileSync('public/hub-manifest.json', 'utf8')).version,
    ),
  },
  plugins: [
    {
      name: 'offline-ocr',
      buildStart() {
        this.emitFile({
          type: 'asset',
          fileName: 'ocr/eng.traineddata.gz',
          source: readFileSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'),
        })
      },
      configureServer(server) {
        server.middlewares.use('/ocr/eng.traineddata.gz', (_, res) =>
          res.end(readFileSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')),
        )
      },
    },
    {
      name: 'origin-device-version',
      transformIndexHtml() {
        const { id, version } = JSON.parse(readFileSync('public/hub-manifest.json','utf8'))
        return [{tag: 'script', attrs: {defer:true, src:'/device-version.js', 'data-app':id, 'data-version':version}}]
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        importScripts: mode === 'browser' ? [] : ['/folio-sync.js'],
        globIgnores: mode === 'browser' ? ['**/folio-sync.js'] : [],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,gz}'],
        navigateFallbackDenylist: [/^\/api\//],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
      },
      includeAssets: ['favicon.ico', 'icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'],
      manifest: {
        id: '/',
        shortcuts: [
          { name: 'New transaction', url: '/?record=1' },
          { name: 'History', url: '/transactions' },
          { name: 'Planner', url: '/planner' },
        ],
        name: 'Folio — Personal Wealth & Cashflow',
        short_name: 'Folio',
        description: 'Personal finance, expense and investment manager',
        theme_color: '#0A0E17',
        background_color: '#0A0E17',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        icons: [
          { src: iconSrc('icon-192.png'), sizes: '192x192', type: 'image/png' },
          { src: iconSrc('icon-512.png'), sizes: '512x512', type: 'image/png' },
          {
            src: iconSrc('icon-512.png'),
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
          { src: iconSrc('icon.svg'), sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
}))
