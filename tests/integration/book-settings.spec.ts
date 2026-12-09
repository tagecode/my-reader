import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeTxtFixture } from '../e2e/fixtures'
import { cleanDataDir, createDataDir, importPaths, launchApp } from '../e2e/support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let bookId: string

test.beforeAll(async () => {
  dataDir = createDataDir('integration-book-settings')
  const txtPath = writeTxtFixture(dataDir, 'per-book.txt')
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [txtPath])
  expect(result.errors).toEqual([])
  bookId = result.imported[0]!
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('saves, loads and clears per-book typography overrides', async () => {
  expect(
    await page.evaluate(
      (id) => window.electronAPI.getBookReaderSettings(id),
      bookId,
    ),
  ).toBeNull()

  const saved = await page.evaluate(
    (id) =>
      window.electronAPI.setBookReaderSettings(id, {
        fontSize: '24',
        fontFamily: 'sans',
        lineHeight: '2',
        paragraphSpacing: '1.2',
        pageMargin: '16',
      }),
    bookId,
  )
  expect(saved).toEqual({
    ok: true,
    settings: {
      fontSize: '24',
      fontFamily: 'sans',
      lineHeight: '2',
      paragraphSpacing: '1.2',
      pageMargin: '16',
    },
  })

  expect(
    await page.evaluate(
      (id) => window.electronAPI.getBookReaderSettings(id),
      bookId,
    ),
  ).toMatchObject({ fontSize: '24', fontFamily: 'sans', pageMargin: '16' })

  await page.evaluate(
    (id) => window.electronAPI.clearBookReaderSettings(id),
    bookId,
  )
  expect(
    await page.evaluate(
      (id) => window.electronAPI.getBookReaderSettings(id),
      bookId,
    ),
  ).toBeNull()
})

test('rejects unknown books and removes overrides with the book', async () => {
  const missing = await page.evaluate(() =>
    window.electronAPI.setBookReaderSettings('missing-book', {
      fontSize: '22',
    }),
  )
  expect(missing).toEqual({ ok: false, error: 'NOT_FOUND' })

  await page.evaluate(
    (id) => window.electronAPI.setBookReaderSettings(id, { fontSize: '22' }),
    bookId,
  )
  await page.evaluate((id) => window.electronAPI.removeBook(id), bookId)
  expect(
    await page.evaluate(
      (id) => window.electronAPI.getBookReaderSettings(id),
      bookId,
    ),
  ).toBeNull()
})
