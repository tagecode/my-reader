import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeChapteredTxtFixture, writeTxtFixture } from '../e2e/fixtures'
import { cleanDataDir, createDataDir, importPaths, launchApp } from '../e2e/support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let chapteredPath: string
let plainPath: string

test.beforeAll(async () => {
  dataDir = createDataDir('integration-txt-toc')
  chapteredPath = writeChapteredTxtFixture(dataDir)
  plainPath = writeTxtFixture(dataDir, 'plain.txt', 20)
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [chapteredPath, plainPath])
  expect(result.errors).toEqual([])
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('returns chapter titles, lines and byte offsets', async () => {
  const chapters = await page.evaluate(
    (filePath) => window.electronAPI.getTxtToc(filePath, 'UTF-8'),
    chapteredPath,
  )

  expect(chapters.map((chapter) => chapter.title)).toEqual([
    '第一章 初见',
    '第二章 远行',
    '第三章 归途',
  ])
  expect(chapters.map((chapter) => chapter.line)).toEqual([3, 53, 103])
  expect(chapters[0]!.byteOffset).toBeGreaterThan(0)
  expect(chapters[1]!.byteOffset).toBeGreaterThan(chapters[0]!.byteOffset)
  expect(chapters[2]!.byteOffset).toBeGreaterThan(chapters[1]!.byteOffset)
})

test('byte offsets point at the chapter line', async () => {
  const firstChunk = await page.evaluate(
    (filePath) => window.electronAPI.readTxtChunk(filePath, 'UTF-8', 0),
    chapteredPath,
  )
  expect(firstChunk.text.startsWith('夜航测试')).toBe(true)

  const chapters = await page.evaluate(
    (filePath) => window.electronAPI.getTxtToc(filePath, 'UTF-8'),
    chapteredPath,
  )
  const second = chapters[1]!
  const chunk = await page.evaluate(
    ({ filePath, offset }) =>
      window.electronAPI.readTxtChunk(filePath, 'UTF-8', offset, 128),
    { filePath: chapteredPath, offset: second.byteOffset },
  )
  expect(chunk.text.startsWith('第二章 远行')).toBe(true)
})

test('returns an empty list when no chapter headings exist', async () => {
  const chapters = await page.evaluate(
    (filePath) => window.electronAPI.getTxtToc(filePath, 'UTF-8'),
    plainPath,
  )
  expect(chapters).toEqual([])
})
