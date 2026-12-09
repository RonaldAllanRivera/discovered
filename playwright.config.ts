import { defineConfig, devices } from '@playwright/test';

const url = 'http://localhost:3100';

export default defineConfig({
  testDir: 'tests/e2e',
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && npm run start -- -p 3100',
    url,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
  use: { baseURL: url },
});
