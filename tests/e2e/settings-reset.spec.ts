import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { cleanDataDir, createDataDir, launchApp } from './support'

let dataDir: string
let app: ElectronApplication
let page: Page

test.beforeAll(async () => {
  dataDir = createDataDir('e2e-settings-reset')
  ;({ app, page } = await launchApp(dataDir))
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('reset restores theme, typography and locale defaults', async () => {
  await page.getByTestId('nav-settings').click()

  await page.getByTestId('theme-dark').click()
  await expect(page.locator('html')).toHaveClass(/dark/)

  const fontSize = page.getByTestId('font-size-input')
  await fontSize.fill('26')
  await page.getByTestId('reading-width-input').fill('900')
  await page.getByTestId('save-reading').click()

  await page.getByTestId('reset-settings').click()

  await expect(page.locator('html')).not.toHaveClass(/dark/)

  const settings = await page.evaluate(() => window.electronAPI.getSettings())
  expect(settings).toMatchObject({
    theme: 'light',
    fontSize: '18',
    readingWidth: '720',
  })
})
