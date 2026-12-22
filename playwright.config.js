import { defineConfig } from '@playwright/test';

// Runs against the built single file, dist/merrick-lab.html. Build first.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4189',
    viewport: { width: 1440, height: 800 },
    reducedMotion: 'reduce',
    // the graphics card where there is one for sure, and the processor elsewhere, which is many times slower
    launchOptions: { args: process.platform === 'darwin' && !process.env.SOFT ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'npx vite preview --port 4189 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:4189/merrick-lab.html', reuseExistingServer: false },
});
