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
  dataDir = createDataDir('integration-stats')
  const txtPath = writeTxtFixture(dataDir, 'stats.txt')
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [txtPath])
  expect(result.errors).toEqual([])
  bookId = result.imported[0]!
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('accumulates reading time and counts active days', async () => {
  await page.evaluate(
    (id) => window.electronAPI.addReadingTime(id, 90),
    bookId,
  )
  await page.evaluate(
    (id) => window.electronAPI.addReadingTime(id, 90),
    bookId,
  )
  const stats = await page.evaluate(() => window.electronAPI.getReadingStats())
  expect(stats.totalSeconds).toBe(180)
  expect(stats.todaySeconds).toBe(180)
  expect(stats.activeDays).toBe(1)
  expect(stats.finishedBooks).toBe(0)
})

test('ignores empty or negative sessions', async () => {
  await page.evaluate((id) => window.electronAPI.addReadingTime(id, 0), bookId)
  await page.evaluate((id) => window.electronAPI.addReadingTime(id, -20), bookId)
  const stats = await page.evaluate(() => window.electronAPI.getReadingStats())
  expect(stats.totalSeconds).toBe(180)
})

test('counts finished books and clears stats when a book is removed', async () => {
  await page.evaluate(
    (id) => window.electronAPI.saveProgress(id, { page: 1 }, 100),
    bookId,
  )
  await expect
    .poll(async () => {
      const stats = await page.evaluate(() => window.electronAPI.getReadingStats())
      return stats.finishedBooks
    })
    .toBe(1)

  await page.evaluate((id) => window.electronAPI.removeBook(id), bookId)
  const stats = await page.evaluate(() => window.electronAPI.getReadingStats())
  expect(stats.totalSeconds).toBe(0)
  expect(stats.finishedBooks).toBe(0)
})
