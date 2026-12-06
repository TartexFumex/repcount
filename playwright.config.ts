/**
 * End-to-end tests: the production build is served locally and driven by a
 * real Chromium with a fake camera (Chrome's built-in test pattern). The real
 * MediaPipe model runs in the browser, and the service worker is real too,
 * so offline mode is tested for real.
 */
import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
const BASE = '/repcount/'

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}${BASE}`,
    trace: 'retain-on-failure',
    locale: 'fr-FR',
    permissions: ['camera'],
  },
  projects: [
    {
      name: 'mobile-chrome',
      use: {
        // A phone-sized Chrome close to the target device (Android).
        ...devices['Pixel 7'],
        launchOptions: {
          // Locally, an already installed Chrome can be used instead of the
          // Playwright download: PLAYWRIGHT_CHROME=/usr/bin/google-chrome
          executablePath: process.env.PLAYWRIGHT_CHROME || undefined,
          args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
        },
      },
    },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
