import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  outputDir: '.cache/playwright/results',
  use: {
    baseURL: 'http://127.0.0.1:4318',
    browserName: 'chromium',
    channel: 'msedge',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:4318/api/health',
    env: { PORT: '4318', ASSETPROMPTER_DATA_DIR: '.cache/e2e' },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
