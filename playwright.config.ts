import { defineConfig } from '@playwright/test'

/**
 * 三层测试：
 * - unit：纯逻辑（Node 环境，不启动 Electron）
 * - integration：启动 Electron，只通过 window.electronAPI 验证 IPC/DB 边界
 * - e2e：启动构建后的 Electron 主进程，走真实 UI
 *
 * integration 与 e2e 都依赖 `pnpm build` 产物（dist-electron/main.js），
 * 因此不要为它们配置浏览器 project / webServer。
 */
export default defineConfig({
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
  projects: [
    {
      name: 'unit',
      testDir: './tests/unit',
    },
    {
      name: 'integration',
      testDir: './tests/integration',
      timeout: 120_000,
    },
    {
      name: 'e2e',
      testDir: './tests/e2e',
    },
  ],
})
