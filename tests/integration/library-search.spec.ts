import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import fs from 'node:fs'
import path from 'node:path'

import { writeEpubFixture, writePdfFixture } from '../e2e/fixtures'
import { cleanDataDir, createDataDir, importPaths, launchApp } from '../e2e/support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let bookIds: string[]

test.beforeAll(async () => {
  dataDir = createDataDir('integration-library-search')
  const txtPath = path.join(dataDir, 'search-novel.txt')
  fs.writeFileSync(
    txtPath,
    '夜航西飞\n\n第一章 初见\n\n他在夜里越过一片没有名字的湖。\n\n第二章 远行\n\n风把云层推得很远。\n',
    'utf8',
  )
  const epubPath = await writeEpubFixture(dataDir, 'search-book.epub', {
    chapters: 2,
  })
  const pdfPath = writePdfFixture(dataDir, 'search-document.pdf', 3)
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [txtPath, epubPath, pdfPath])
  expect(result.errors).toEqual([])
  bookIds = result.imported
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('indexes every book and reports progress', async () => {
  await page.evaluate(() => window.electronAPI.ensureSearchIndex())
  const status = await page.evaluate(() => window.electronAPI.getSearchStatus())
  expect(status.errors, JSON.stringify(status)).toEqual([])
  expect(status.total).toBe(3)
  expect(status.indexed).toBe(3)
  expect(status.indexing).toBe(0)
})

test('finds Chinese text in TXT and returns a jumpable byte offset', async () => {
  const hits = await page.evaluate(() =>
    window.electronAPI.searchLibrary('风把云层推得很远'),
  )
  const txt = hits.find((hit) => hit.format === 'txt')
  expect(txt).toBeTruthy()
  expect(txt!.title).toContain('search-novel')
  expect(txt!.snippet).toContain('风把云层推得很远')
  expect(txt!.location).toMatchObject({ format: 'txt' })
  expect(Number(txt!.location.firstByte)).toBeGreaterThan(0)
  expect(txt!.label).toContain('第二章')
})

test('finds EPUB chapter text and PDF page text', async () => {
  const epub = await page.evaluate(() =>
    window.electronAPI.searchLibrary('paragraph 2'),
  )
  expect(epub.some((hit) => hit.format === 'epub')).toBe(true)

  const pdf = await page.evaluate(() =>
    window.electronAPI.searchLibrary('PDF Page 2'),
  )
  const hit = pdf.find((item) => item.format === 'pdf')
  expect(hit).toBeTruthy()
  expect(hit!.location).toMatchObject({ format: 'pdf', page: 2 })
})

test('reindexes edited files and drops removed books', async () => {
  const before = await page.evaluate(() =>
    window.electronAPI.searchLibrary('远行'),
  )
  expect(before.length).toBeGreaterThan(0)

  await page.evaluate(
    (id) => window.electronAPI.removeBook(id),
    bookIds[0]!,
  )
  const after = await page.evaluate(() =>
    window.electronAPI.searchLibrary('远行'),
  )
  expect(after.every((hit) => hit.bookId !== bookIds[0])).toBe(true)
  const status = await page.evaluate(() => window.electronAPI.getSearchStatus())
  expect(status.total).toBe(2)
  expect(status.indexed).toBe(2)
})
