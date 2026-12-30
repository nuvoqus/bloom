import { defineConfig } from '@playwright/test'
// Uses the Chrome already on the computer. Set CHROME_PATH if it lives somewhere unusual.
const executablePath = process.env.CHROME_PATH
export default defineConfig({
  testDir: 'e2e', timeout: 40_000, fullyParallel: true, workers: 3, reporter: 'line',
  use: { baseURL: 'http://localhost:3111', viewport: { width: 390, height: 844 }, launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'], ...(executablePath ? { executablePath } : {}) }, ...(executablePath ? {} : { channel: 'chrome' }) },
  webServer: { command: 'npx next start -p 3111', url: 'http://localhost:3111', reuseExistingServer: false },
})
