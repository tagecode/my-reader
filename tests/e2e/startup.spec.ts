import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeTxtFixture } from './fixtures'
import { cleanDataDir, createDataDir, launchApp } from './support'

let dataDir: string
let app: ElectronApplication
let page: Page

test.beforeAll(async () => {
  dataDir = createDataDir('e2e-startup')
  const txtPath = writeTxtFixture(dataDir, 'startup-sample.txt', 60)
  // 模拟「双击已关联文件启动」：把书籍路径作为 argv 传入
  ;({ app, page } = await launchApp(dataDir, {}, [txtPath]))
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('opens the file passed on the command line', async () => {
  await expect(page.getByTestId('txt-content')).toBeVisible()
  await expect(page.getByTestId('txt-content')).toContainText('Line 001')

  const books = await page.evaluate(() => window.electronAPI.listBooks())
  expect(books).toHaveLength(1)
  expect(books[0]!.title).toBe('startup-sample')

  await expect(page.locator('h1')).toContainText('startup-sample')
})
