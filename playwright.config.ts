import { defineConfig } from '@playwright/test'

// Needs a production build first: `npm run build && npm run e2e`.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: { actionTimeout: 5_000, channel: 'chrome', baseURL: 'http://localhost:4199', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  webServer: { command: 'npx vite preview --port 4199 --strictPort', url: 'http://localhost:4199', reuseExistingServer: false },
})
