import { defineConfig } from '@playwright/test';

// Uses Debian's chromium (apt), not a browser downloaded by Playwright. Build first: npm run build.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:4403',
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.CHROME_PATH ?? '/usr/bin/chromium' },
    trace: 'off',
  },
  webServer: {
    command: 'npx vite preview --host 127.0.0.1 --port 4403 --strictPort',
    url: 'http://127.0.0.1:4403',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
