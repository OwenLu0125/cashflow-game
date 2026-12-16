import { defineConfig, devices } from '@playwright/test'

// E2E tests live in tests/e2e.
// Browsers are not installed by default in this bootstrap
// (`npx playwright install` if you need to run `npm run e2e`).
// Each worktree uses its own port (E2E_PORT) so runs never hit another worktree's dev server.
const port = Number(process.env.E2E_PORT ?? 5173)

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'on-first-retry',
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
  },
  // Default: Chromium only (fast per-PR gate). E2E_ALL_BROWSERS=1 adds Firefox + WebKit (release gate).
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ...(process.env.E2E_ALL_BROWSERS
      ? [
          { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
          { name: 'webkit', use: { ...devices['Desktop Safari'] } },
        ]
      : []),
  ],
})
