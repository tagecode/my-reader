import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { cleanDataDir, createDataDir, testEnv } from './support'

/**
 * Windows 绿色版验收：portable 运行时无法自我替换，更新面板应显示「不支持」。
 * 依赖本机已执行过 electron-builder --win（release/win-unpacked）。
 */
test.describe.configure({ mode: 'serial' })

function findUnpackedExecutable(): string | null {
  const dir = path.join(process.cwd(), 'release', 'win-unpacked')
  if (!fs.existsSync(dir)) return null
  const candidate = fs
    .readdirSync(dir)
    .filter((name) => name.toLowerCase().endsWith('.exe'))
    .find((name) => !name.toLowerCase().startsWith('elevate'))
  return candidate ? path.join(dir, candidate) : null
}

test.describe('Portable build', () => {
  const executable = findUnpackedExecutable()
  let app: ElectronApplication | undefined
  let page: Page | undefined
  let dataDir = ''

  test.beforeAll(async () => {
    test.skip(!executable, 'release/win-unpacked not built on this machine')
    dataDir = createDataDir('portable')
    app = await electron.launch({
      executablePath: executable!,
      args: ['--lang=en-US'],
      env: testEnv(dataDir, {
        PORTABLE_EXECUTABLE_DIR: path.dirname(executable!),
      }),
    })
    page = await app.firstWindow()
    await page
      .locator('[data-testid="library-page"]')
      .waitFor({ state: 'visible', timeout: 30_000 })
  })

  test.afterAll(async () => {
    await app?.close()
    cleanDataDir(dataDir)
  })

  test('update panel reports portable instead of downloading', async () => {
    await page!.getByTestId('nav-settings').click()
    await page!.getByTestId('settings-tab-general').click()

    const status = page!.getByTestId('update-status')
    await page!.getByTestId('update-check').click()
    await expect(status).toHaveAttribute('data-state', 'unsupported', {
      timeout: 15_000,
    })
    await expect(status).toHaveAttribute('data-reason', 'portable')
    await expect(page!.getByTestId('update-check')).toBeDisabled()
  })
})
