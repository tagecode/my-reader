import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeEpubFixture } from '../e2e/fixtures'
import { cleanDataDir, createDataDir, importPaths, launchApp } from '../e2e/support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let bookId: string

test.beforeAll(async () => {
  dataDir = createDataDir('integration-bookmarks')
  const epubPath = await writeEpubFixture(dataDir, 'bookmarks.epub')
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [epubPath])
  bookId = result.imported[0]!
  await page.reload()
  await page.locator('[data-testid="library-page"]').waitFor()
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('creates, lists and removes bookmarks', async () => {
  const first = await page.evaluate(
    ({ id }) =>
      window.electronAPI.createBookmark(
        id,
        'First bookmark',
        JSON.stringify({ cfi: 'epubcfi(/6/2)', fraction: 0.1 }),
        10,
      ),
    { id: bookId },
  )
  const second = await page.evaluate(
    ({ id }) =>
      window.electronAPI.createBookmark(
        id,
        'Second bookmark',
        JSON.stringify({ cfi: 'epubcfi(/6/4)', fraction: 0.5 }),
        50,
      ),
    { id: bookId },
  )

  expect(first.id).toBeTruthy()
  expect(second.id).toBeTruthy()
  expect(first.id).not.toBe(second.id)

  const list = await page.evaluate(
    (id) => window.electronAPI.listBookmarks(id),
    bookId,
  )
  expect(list).toHaveLength(2)
  expect(list.map((item) => item.label).sort()).toEqual([
    'First bookmark',
    'Second bookmark',
  ])
  expect(list.map((item) => item.progress_percent).sort()).toEqual([10, 50])

  await page.evaluate(
    (id) => window.electronAPI.removeBookmark(id),
    first.id,
  )
  const afterRemove = await page.evaluate(
    (id) => window.electronAPI.listBookmarks(id),
    bookId,
  )
  expect(afterRemove.map((item) => item.id)).toEqual([second.id])
})

test('filtering by book id returns only that book', async () => {
  const other = await page.evaluate(() =>
    window.electronAPI.listBookmarks('missing-book-id'),
  )
  expect(other).toEqual([])
})

test('deleting the book cascades its bookmarks', async () => {
  const before = await page.evaluate(
    (id) => window.electronAPI.listBookmarks(id),
    bookId,
  )
  expect(before.length).toBeGreaterThan(0)

  await page.evaluate((id) => window.electronAPI.removeBook(id), bookId)
  const after = await page.evaluate(
    (id) => window.electronAPI.listBookmarks(id),
    bookId,
  )
  expect(after).toEqual([])
})
