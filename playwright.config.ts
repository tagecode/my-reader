import { defineConfig } from '@playwright/test'

/**
 * Electron E2E：Playwright 直接启动构建后的 Electron 主进程（dist-electron/main.js），
 * 因此运行前需要先 `pnpm build`。不使用浏览器 project / webServer。
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }]]
    : [['list']],
  use: {
    trace: 'retain-on-failure',
  },
})
