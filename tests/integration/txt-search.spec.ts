import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeGbkTxtFixture, writeTxtFixture } from '../e2e/fixtures'
import { cleanDataDir, createDataDir, importPaths, launchApp } from '../e2e/support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let txtPath: string
let gbkPath: string

test.beforeAll(async () => {
  dataDir = createDataDir('integration-txt-search')
  txtPath = writeTxtFixture(dataDir, 'search.txt', 300)
  gbkPath = writeGbkTxtFixture(dataDir, 'search-gbk.txt', 40)
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [txtPath, gbkPath])
  expect(result.errors).toEqual([])
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('finds UTF-8 hits with line numbers and byte offsets', async () => {
  const result = await page.evaluate(
    ({ path }) => window.electronAPI.searchTxt(path, 'UTF-8', 'Line 042'),
    { path: txtPath },
  )
  expect(result.truncated).toBe(false)
  expect(result.hits).toHaveLength(1)
  expect(result.hits[0]!.line).toBe(42)
  expect(result.hits[0]!.byteOffset).toBeGreaterThan(0)
  expect(result.hits[0]!.excerpt).toContain('Line 042')
})

test('respects the result limit and reports truncation', async () => {
  const result = await page.evaluate(
    ({ path }) => window.electronAPI.searchTxt(path, 'UTF-8', 'Line 0', 5),
    { path: txtPath },
  )
  expect(result.hits).toHaveLength(5)
  expect(result.truncated).toBe(true)
})

test('searches GBK text without mojibake', async () => {
  const result = await page.evaluate(
    ({ path }) => window.electronAPI.searchTxt(path, 'GBK', '中文行 007'),
    { path: gbkPath },
  )
  expect(result.hits).toHaveLength(1)
  expect(result.hits[0]!.line).toBe(7)
  expect(result.hits[0]!.excerpt).toContain('GBK 中文行 007')
})

test('returns no hits for an empty or absent query', async () => {
  const empty = await page.evaluate(
    ({ path }) => window.electronAPI.searchTxt(path, 'UTF-8', '   '),
    { path: txtPath },
  )
  expect(empty.hits).toEqual([])
  expect(empty.truncated).toBe(false)

  const absent = await page.evaluate(
    ({ path }) => window.electronAPI.searchTxt(path, 'UTF-8', 'zzz-not-here'),
    { path: txtPath },
  )
  expect(absent.hits).toEqual([])
})
