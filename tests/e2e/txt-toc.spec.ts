import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeChapteredTxtFixture } from './fixtures'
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
  dataDir = createDataDir('e2e-txt-toc')
  const txtPath = writeChapteredTxtFixture(dataDir)
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [txtPath])
  bookId = result.imported[0]!
  await page.reload()
  await page.locator('[data-testid="library-page"]').waitFor()
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('lists detected chapters, jumps to one and labels its bookmark', async () => {
  await openBookByCard(page, bookId)
  await page.locator('[data-testid="txt-content"]').waitFor()
  await expect(page.getByTestId('reader-sidebar')).toBeVisible()

  await page.getByTestId('reader-sidebar').click()
  await expect(page.getByTestId('sidebar-tab-toc')).toBeVisible()
  await expect(
    page.getByRole('button', { name: '第一章 初见' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: '第二章 远行' }),
  ).toBeVisible()

  await page.getByRole('button', { name: '第二章 远行' }).click()

  await expect
    .poll(
      async () =>
        page
          .getByTestId('txt-content')
          .evaluate((el) => (el.textContent ?? '').trim().slice(0, 6)),
      { timeout: 10_000 },
    )
    .toBe('第二章 远行')
  await expect(page.getByTestId('reader-subtitle')).toContainText('第二章 远行')

  await page.getByTestId('reader-add-bookmark').click()
  await expect(page.getByTestId('bookmark-item')).toContainText('第二章 远行')
})
