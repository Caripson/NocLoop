import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 3,
  timeout: 45000,
  expect: { timeout: 8000 },
  use: { trace: 'off', screenshot: 'off', video: 'off', serviceWorkers: 'block' },
  projects: [
    // One desktop connector owns the test port at a time.
    { name: 'mcp', testMatch: '**/*.mcp.ts', workers: 1 },
    { name: 'chromium', use: { browserName: 'chromium' } },
    {
      name: 'firefox',
      use: { browserName: 'firefox', launchOptions: { executablePath: process.env.PW_FIREFOX_PATH } },
    },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'node --import tsx scripts/server.ts 4187',
    url: 'http://127.0.0.1:4187/',
    reuseExistingServer: false,
  },
})
