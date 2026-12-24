import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * The app is published on GitHub Pages under https://<user>.github.io/repcount/,
 * so every asset URL must be prefixed with the repository name.
 * Override with BASE_PATH=/ for a custom domain or local preview at the root.
 */
const base = process.env.BASE_PATH ?? '/repcount/'

/** Version shown in the settings screen. */
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      // Let the user decide when to reload into a new version (see UpdateBanner).
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'RepCount',
        short_name: 'RepCount',
        description: 'Counts push-ups, sit-ups and pull-ups with your camera. Works offline.',
        lang: 'fr',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'any',
        background_color: '#ffd21f',
        theme_color: '#ffd21f',
        categories: ['health', 'fitness', 'sports'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the app shell, the MediaPipe WASM runtime and the "lite"
        // pose model, so the very first visit makes the app work offline.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest,wasm}', 'models/pose_landmarker_lite.task'],
        // The WASM runtime is about 15 MB: raise Workbox's 2 MB default.
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            // The heavier "full" model is only downloaded if chosen in the
            // settings, then kept for offline use.
            urlPattern: /\/models\/pose_landmarker_full\.task$/,
            handler: 'CacheFirst',
            options: { cacheName: 'pose-models', expiration: { maxEntries: 2 } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    // The PWA virtual module only exists in a real Vite build.
    alias: { 'virtual:pwa-register/react': new URL('./src/test/pwaRegisterStub.ts', import.meta.url).pathname },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.*', 'src/test/**', 'src/main.tsx', 'src/vite-env.d.ts'],
      reporter: ['text', 'html', 'json-summary'],
      // The CI fails if coverage drops below these levels.
      thresholds: { statements: 90, branches: 85, functions: 90, lines: 90 },
    },
  },
})
