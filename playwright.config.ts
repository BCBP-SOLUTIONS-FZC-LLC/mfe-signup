// The browser suite (LLD §15 test/browser): the production build served with the sign-up CSP and Trusted
// Types enforced (test/browser/server.mjs), in Chromium, Firefox and WebKit. `npm run test:browser` builds first.
import { defineConfig, devices } from '@playwright/test'

const PORT = 5110
export default defineConfig({
  testDir: 'test/browser',
  testMatch: '**/*.spec.ts',
  // One worker: the suite switches the mock BFF's scenario on a shared server.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  webServer: { command: `node test/browser/server.mjs ${PORT}`, url: `http://localhost:${PORT}/healthz`, reuseExistingServer: !process.env.CI, timeout: 30_000 },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
