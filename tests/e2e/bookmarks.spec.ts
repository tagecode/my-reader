import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeTxtFixture } from './fixtures'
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
  dataDir = createDataDir('e2e-bookmarks')
  const txtPath = writeTxtFixture(dataDir, 'bookmarks.txt', 300)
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

test('adds a bookmark from the toolbar and shows it in the sidebar', async () => {
  await openBookByCard(page, bookId)
  await page.locator('[data-testid="txt-content"]').waitFor()

  await page.getByTestId('reader-add-bookmark').click()

  // 新增书签后会自动打开侧栏并切到书签页
  await expect(page.getByTestId('bookmark-item')).toHaveCount(1)

  const bookmarks = await page.evaluate(
    (id) => window.electronAPI.listBookmarks(id),
    bookId,
  )
  expect(bookmarks).toHaveLength(1)
  expect(bookmarks[0]!.label).toBeTruthy()
  expect(bookmarks[0]!.position).toBeTruthy()
})

test('adds a second bookmark and removes one', async () => {
  // 先关掉遮罩，再滚动到中间位置新增第二个书签
  const close = page.getByRole('button', { name: 'Close', exact: true })
  if (await close.isVisible()) await close.click()

  const scroll = page.getByTestId('txt-scroll')
  await scroll.evaluate((el) => {
    el.scrollTop = Math.floor((el.scrollHeight - el.clientHeight) * 0.6)
  })
  await page.waitForTimeout(300)
  await page.getByTestId('reader-add-bookmark').click()

  await expect(page.getByTestId('bookmark-item')).toHaveCount(2)

  const first = page.getByTestId('bookmark-item').first()
  await first.hover()
  await first.getByTestId('bookmark-remove').click()

  await expect(page.getByTestId('bookmark-item')).toHaveCount(1)
  const bookmarks = await page.evaluate(
    (id) => window.electronAPI.listBookmarks(id),
    bookId,
  )
  expect(bookmarks).toHaveLength(1)
})

test('bookmark is restored after reopening the book', async () => {
  await page.getByTestId('reader-back').click()
  await page.locator('[data-testid="library-page"]').waitFor()
  await openBookByCard(page, bookId)
  await page.getByTestId('reader-sidebar').click()
  await page.getByTestId('sidebar-tab-bookmarks').click()
  await expect(page.getByTestId('bookmark-item')).toHaveCount(1)
})
