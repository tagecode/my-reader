import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeGbkTxtFixture } from './fixtures'
import {
  cleanDataDir,
  createDataDir,
  importPaths,
  launchApp,
  openBookByCard,
} from './support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let bookId: string

test.beforeAll(async () => {
  dataDir = createDataDir('e2e-encoding')
  const gbkPath = writeGbkTxtFixture(dataDir)
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [gbkPath])
  bookId = result.imported[0]!
  await page.reload()
  await page.locator('[data-testid="library-page"]').waitFor()
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('detects GBK automatically when opening the book', async () => {
  await openBookByCard(page, bookId)
  await expect(page.getByTestId('txt-content')).toContainText('GBK 中文行 001')
})

test('manual encoding switch re-decodes the file', async () => {
  const content = page.getByTestId('txt-content')

  await page.getByTestId('txt-encoding-UTF-8').click()
  await expect(content).not.toContainText('中文行 001')

  await page.getByTestId('txt-encoding-GBK').click()
  await expect(content).toContainText('GBK 中文行 001')
})

test('keeps the chosen encoding in the saved position', async () => {
  const scroll = page.getByTestId('txt-scroll')
  await scroll.evaluate((el) => {
    el.scrollTop = Math.floor(el.scrollHeight / 2)
    el.dispatchEvent(new Event('scroll', { bubbles: true }))
  })
  await page.waitForTimeout(600)

  await page.getByTestId('reader-back').click()
  await page.locator('[data-testid="library-page"]').waitFor()

  const progress = await page.evaluate(
    (id) => window.electronAPI.getProgress(id),
    bookId,
  )
  expect(progress).not.toBeNull()
  const position = JSON.parse(progress!.position) as { encoding?: string }
  expect(position.encoding).toBe('GBK')
})
