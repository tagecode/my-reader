import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  writeEpubFixture,
  writePdfFixture,
  writeTxtFixture,
} from '../e2e/fixtures'
import { cleanDataDir, createDataDir, importPaths, launchApp } from '../e2e/support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let txtPath: string
let epubPath: string
let pdfPath: string
let ids: string[] = []

test.beforeAll(async () => {
  dataDir = createDataDir('integration-library')
  txtPath = writeTxtFixture(dataDir, 'alpha.txt')
  epubPath = await writeEpubFixture(dataDir, 'alpha.epub')
  pdfPath = writePdfFixture(dataDir, 'alpha.pdf')
  fs.writeFileSync(path.join(dataDir, 'unsupported.md'), '# not a book')

  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [txtPath, epubPath, pdfPath])
  expect(result.errors).toEqual([])
  expect(result.imported).toHaveLength(3)
  ids = result.imported
  await page.reload()
  await page.locator('[data-testid="library-page"]').waitFor()
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('exposes imported books with formats, sizes and metadata', async () => {
  const books = await page.evaluate(() => window.electronAPI.listBooks())
  expect(books).toHaveLength(3)
  expect(books.map((book) => book.format).sort()).toEqual([
    'epub',
    'pdf',
    'txt',
  ])
  for (const book of books) {
    expect(book.file_size).toBeGreaterThan(0)
  }

  const epub = books.find((book) => book.format === 'epub')
  expect(epub?.title).toBe('E2E EPUB Fixture')

  const epubById = await page.evaluate(
    (id) => window.electronAPI.getBook(id),
    epub!.id,
  )
  expect(epubById?.title).toBe('E2E EPUB Fixture')
})

test('rejects duplicates, unsupported formats and missing files', async () => {
  const duplicate = await page.evaluate(
    (file) => window.electronAPI.importPaths([file]),
    txtPath,
  )
  expect(duplicate).toEqual({
    imported: [],
    errors: [{ path: txtPath, code: 'DUPLICATE' }],
  })

  const unsupported = await page.evaluate(
    (file) => window.electronAPI.importPaths([file]),
    path.join(dataDir, 'unsupported.md'),
  )
  expect(unsupported.errors[0]?.code).toBe('UNSUPPORTED_FORMAT')

  const missing = await page.evaluate(
    (file) => window.electronAPI.importPaths([file]),
    path.join(dataDir, 'missing.txt'),
  )
  expect(missing.errors[0]?.code).toBe('NOT_A_FILE')
})

test('reads files only when they are part of the library', async () => {
  const base64 = await page.evaluate(
    (file) => window.electronAPI.readFileBase64(file),
    txtPath,
  )
  expect(Buffer.from(base64, 'base64').toString('utf8')).toContain('Line 001')

  const fileUrl = await page.evaluate(
    (file) => window.electronAPI.toFileUrl(file),
    epubPath,
  )
  expect(fileUrl).toContain('myreader://')

  const foreign = path.join(os.tmpdir(), `myreader-foreign-${Date.now()}.txt`)
  fs.writeFileSync(foreign, 'should never be readable')
  try {
    await expect(
      page.evaluate((file) => window.electronAPI.readFileBase64(file), foreign),
    ).rejects.toThrow(/BOOK_ACCESS_DENIED/)
    await expect(
      page.evaluate((file) => window.electronAPI.toFileUrl(file), foreign),
    ).rejects.toThrow(/BOOK_ACCESS_DENIED/)
  } finally {
    fs.rmSync(foreign, { force: true })
  }
})

test('detects TXT encoding and returns chunk text', async () => {
  const encoding = await page.evaluate(
    (file) => window.electronAPI.detectTxtEncoding(file),
    txtPath,
  )
  expect(encoding).toBe('UTF-8')

  const chunk = await page.evaluate(
    (file) => window.electronAPI.readTxtChunk(file, 'UTF-8', 0, 4096),
    txtPath,
  )
  expect(chunk.text).toContain('Line 001')
  expect(chunk.text).not.toContain('\uFFFD')
})

test('returns no cover for an EPUB without one', async () => {
  const epubId = ids[1]!
  const cover = await page.evaluate(
    (id) => window.electronAPI.getCover(id),
    epubId,
  )
  expect(cover).toBeNull()
})

test('removes a book and its database row', async () => {
  const pdfId = ids[2]!
  await page.evaluate((id) => window.electronAPI.removeBook(id), pdfId)
  const books = await page.evaluate(() => window.electronAPI.listBooks())
  expect(books.map((book) => book.id)).not.toContain(pdfId)
})
