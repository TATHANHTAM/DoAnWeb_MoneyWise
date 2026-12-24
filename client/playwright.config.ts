import { defineConfig } from '@playwright/test';

const baseURL = 'http://localhost:3000';
const api = 'http://127.0.0.1:5000';
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  reporter: 'list',
  outputDir: 'test-results',
  use: { baseURL, channel: process.env.PW_CHANNEL || 'chrome' },
  webServer: [
    {
      command: 'npm run dev:memory',
      cwd: '../server',
      env: { PORT: '5000', CLIENT_URL: baseURL },
      url: api + '/api/health',
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: 'npm run build && npm start',
      env: { API_ORIGIN: 'http://localhost:5000', NEXT_PUBLIC_EVENTS_ORIGIN: 'http://localhost:5000' },
      url: baseURL,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
