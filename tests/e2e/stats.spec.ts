import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeTxtFixture } from './fixtures'
import { cleanDataDir, createDataDir, importPaths, launchApp } from './support'

test.describe.configure({ mode: 'serial' })

test.describe('reading stats', () => {
  let app: ElectronApplication
  let page: Page
  let dataDir: string

  test.beforeAll(async () => {
    dataDir = createDataDir('stats')
    const txtPath = writeTxtFixture(dataDir, 'stats.txt')
    ;({ app, page } = await launchApp(dataDir))
    const result = await importPaths(page, [txtPath])
    expect(result.errors).toEqual([])
    await page.reload()
    const bookId = result.imported[0]!
    await page.evaluate(
      (id) => window.electronAPI.addReadingTime(id, 600),
      bookId,
    )
    await page.evaluate(
      (id) => window.electronAPI.saveProgress(id, { page: 1 }, 100),
      bookId,
    )
  })

  test.afterAll(async () => {
    await app?.close()
    cleanDataDir(dataDir)
  })

  test('shows accumulated reading time in settings', async () => {
    await page.getByTestId('nav-settings').click()
    await page.getByTestId('settings-tab-reading').click()
    await expect(page.getByTestId('stats-total')).toContainText('10 min')
    await expect(page.getByTestId('stats-today')).toContainText('10 min')
    await expect(page.getByTestId('stats-days')).toHaveText('1')
    await expect(page.getByTestId('stats-finished')).toHaveText('1')
  })
})
