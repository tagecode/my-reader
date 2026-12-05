import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { cleanDataDir, createDataDir, launchApp } from './support'

/**
 * 持久化验收：主题与界面语言写入 settings 表，重启后仍然生效。
 */
test.describe.configure({ mode: 'serial' })

test.describe('Preferences persistence', () => {
  let dataDir: string
  let firstApp: ElectronApplication | undefined
  let secondApp: ElectronApplication | undefined
  let page: Page | undefined

  test.beforeAll(() => {
    dataDir = createDataDir('persist')
  })

  test.afterAll(async () => {
    await firstApp?.close()
    await secondApp?.close()
    cleanDataDir(dataDir)
  })

  test('theme and language survive a restart', async () => {
    const first = await launchApp(dataDir)
    firstApp = first.app
    page = first.page

    await page.getByTestId('nav-settings').click()
    await page.getByTestId('theme-dark').click()
    await expect
      .poll(() =>
        page!.evaluate(() => document.documentElement.classList.contains('dark')),
      )
      .toBe(true)

    await page.getByTestId('settings-tab-general').click()
    await page.getByTestId('locale-zh-TW').click()
    await expect
      .poll(() => page!.evaluate(() => document.documentElement.lang))
      .toBe('zh-TW')

    await first.app.close()
    firstApp = undefined

    const second = await launchApp(dataDir)
    secondApp = second.app
    page = second.page

    await expect
      .poll(() => page!.evaluate(() => document.documentElement.lang))
      .toBe('zh-TW')
    await expect
      .poll(() =>
        page!.evaluate(() => document.documentElement.classList.contains('dark')),
      )
      .toBe(true)
  })
})
