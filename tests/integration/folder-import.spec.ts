import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

import { writeTxtFixture } from '../e2e/fixtures'
import { cleanDataDir, createDataDir, launchApp } from '../e2e/support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let folder: string
let app: ElectronApplication
let page: Page

test.beforeAll(async () => {
  dataDir = createDataDir('integration-folder-import')
  folder = path.join(dataDir, '书库')
  const nested = path.join(folder, '子目录')
  fs.mkdirSync(nested, { recursive: true })
  writeTxtFixture(folder, 'one.txt')
  writeTxtFixture(nested, 'two.txt')
  fs.writeFileSync(path.join(folder, 'ignore.md'), '# nope')
  fs.writeFileSync(path.join(nested, '.hidden.txt'), 'hidden')
  ;({ app, page } = await launchApp(dataDir))
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('imports supported files recursively and skips hidden/unsupported', async () => {
  const result = await page.evaluate(
    (directory) => window.electronAPI.importFolder(directory),
    folder,
  )
  expect(result.errors).toEqual([])
  expect(result.imported).toHaveLength(2)

  await page.reload()
  const books = await page.evaluate(() => window.electronAPI.listBooks())
  expect(books.map((book) => book.file_path).sort()).toEqual(
    [path.join(folder, 'one.txt'), path.join(folder, '子目录', 'two.txt')].sort(),
  )
})

test('reports duplicate files on a second import', async () => {
  const result = await page.evaluate(
    (directory) => window.electronAPI.importFolder(directory),
    folder,
  )
  expect(result.imported).toEqual([])
  expect(result.errors.map((error) => error.code).sort()).toEqual([
    'DUPLICATE',
    'DUPLICATE',
  ])
})

test('reports a path that is not a folder', async () => {
  const result = await page.evaluate(
    (file) => window.electronAPI.importFolder(file),
    path.join(folder, 'one.txt'),
  )
  expect(result.imported).toEqual([])
  expect(result.errors[0]?.code).toBe('NOT_A_DIRECTORY')
})
