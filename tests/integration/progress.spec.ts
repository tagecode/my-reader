import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import path from 'node:path'

import { writeTxtFixture } from '../e2e/fixtures'
import { cleanDataDir, createDataDir, importPaths, launchApp } from '../e2e/support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let bookId: string

test.beforeAll(async () => {
  dataDir = createDataDir('integration-progress')
  const txtPath = writeTxtFixture(dataDir, 'progress.txt', 300)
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

test('persists position and clamps percentages', async () => {
  const position = { encoding: 'UTF-8', firstByte: 0, scrollTop: 120 }
  await page.evaluate(
    ({ id, pos }) => window.electronAPI.saveProgress(id, pos, 42.5),
    { id: bookId, pos: position },
  )

  const saved = await page.evaluate(
    (id) => window.electronAPI.getProgress(id),
    bookId,
  )
  expect(saved?.progress_percent).toBe(42.5)
  expect(JSON.parse(saved!.position)).toEqual(position)

  await page.evaluate(
    ({ id, pos }) => window.electronAPI.saveProgress(id, pos, 150),
    { id: bookId, pos: position },
  )
  expect(
    (await page.evaluate((id) => window.electronAPI.getProgress(id), bookId))
      ?.progress_percent,
  ).toBe(100)

  await page.evaluate(
    ({ id, pos }) => window.electronAPI.saveProgress(id, pos, -5),
    { id: bookId, pos: position },
  )
  expect(
    (await page.evaluate((id) => window.electronAPI.getProgress(id), bookId))
      ?.progress_percent,
  ).toBe(0)
})

test('recent reading requires a progress row and can be cleared', async () => {
  await page.evaluate((id) => window.electronAPI.touchLastRead(id), bookId)

  const recent = await page.evaluate(() =>
    window.electronAPI.listRecentBooks(10),
  )
  expect(recent.map((book) => book.id)).toContain(bookId)

  await page.evaluate((id) => window.electronAPI.clearRecentReading(id), bookId)
  const cleared = await page.evaluate(() =>
    window.electronAPI.listRecentBooks(10),
  )
  expect(cleared.map((book) => book.id)).not.toContain(bookId)

  // 重新写入进度后又能进入最近阅读
  const position = { encoding: 'UTF-8', firstByte: 0, scrollTop: 0 }
  await page.evaluate(
    ({ id, pos }) => window.electronAPI.saveProgress(id, pos, 10),
    { id: bookId, pos: position },
  )
  const again = await page.evaluate(() => window.electronAPI.listRecentBooks(10))
  expect(again.map((book) => book.id)).toContain(bookId)
})

test('toggles favorites', async () => {
  await page.evaluate((id) => window.electronAPI.setBookFavorite(id, true), bookId)
  let book = await page.evaluate((id) => window.electronAPI.getBook(id), bookId)
  expect(book?.is_favorite).toBe(1)

  await page.evaluate((id) => window.electronAPI.setBookFavorite(id, false), bookId)
  book = await page.evaluate((id) => window.electronAPI.getBook(id), bookId)
  expect(book?.is_favorite).toBe(0)
})

test('stored file path still points at the fixture', async () => {
  const book = await page.evaluate((id) => window.electronAPI.getBook(id), bookId)
  expect(path.basename(book!.file_path)).toBe('progress.txt')
})
