import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

import { writeEpubFixture, writePdfFixture } from './fixtures'
import {
  cleanDataDir,
  createDataDir,
  importPaths,
  launchApp,
} from './support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: Awaited<ReturnType<typeof launchApp>>['app']
let page: Awaited<ReturnType<typeof launchApp>>['page']

test.beforeAll(async () => {
  dataDir = createDataDir('e2e-fulltext-search')
  const txtPath = path.join(dataDir, 'fulltext-novel.txt')
  fs.writeFileSync(
    txtPath,
    [
      '夜航西飞',
      '',
      '第一章 初见',
      '',
      '他在夜里越过一片没有名字的湖。',
      '',
      '第二章 远行',
      '',
      '风把云层推得很远，远处的海岸线像一条旧书脊。',
      '',
      '第三章 归途',
      '',
      '跑道尽头的灯一盏一盏亮起来。',
      '',
    ].join('\n'),
    'utf8',
  )
  const epubPath = await writeEpubFixture(dataDir, 'fulltext-book.epub', {
    chapters: 2,
  })
  const pdfPath = writePdfFixture(dataDir, 'fulltext-document.pdf', 2)
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [txtPath, epubPath, pdfPath])
  expect(result.errors).toEqual([])
  await page.reload()
  await expect(page.getByTestId('library-page')).toBeVisible()
  await page.evaluate(() => window.electronAPI.ensureSearchIndex())
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('searches the whole library and jumps to the matching chapter', async () => {
  await page.getByTestId('library-fulltext-button').click()
  await expect(page.getByTestId('fulltext-dialog')).toBeVisible()
  await expect(page.getByTestId('fulltext-status')).toContainText(
    'Indexed 3 of 3 books',
  )

  await page.getByTestId('fulltext-input').fill('风把云层推得很远')
  const result = page.getByTestId('fulltext-result').first()
  await expect(result).toBeVisible()
  await expect(result).toContainText('第二章 远行')
  await result.click()

  await expect(page.getByTestId('reader-back')).toBeVisible()
  await expect(page.getByTestId('reader-subtitle')).toContainText('第二章')
  await expect(page.getByTestId('txt-content')).toContainText('风把云层推得很远')
})

test('shows an empty state for a phrase that is not in the library', async () => {
  if (await page.getByTestId('reader-back').isVisible().catch(() => false)) {
    await page.getByTestId('reader-back').click()
  }
  await page.getByTestId('library-fulltext-button').click()
  await page.getByTestId('fulltext-input').fill('一段并不存在的文字')
  await expect(page.getByText('No passages found')).toBeVisible()
  await page.keyboard.press('Escape')
})

test('jumps to EPUB chapters and PDF pages from full-text results', async () => {
  await page.getByTestId('library-fulltext-button').click()
  await page.getByTestId('fulltext-input').fill('paragraph 2')
  const epubResult = page
    .locator('section')
    .filter({ hasText: 'E2E EPUB Fixture' })
    .getByTestId('fulltext-result')
    .first()
  await expect(epubResult).toBeVisible()
  await epubResult.click()
  await expect(page.getByTestId('reader-back')).toBeVisible()
  await expect(page.getByTestId('reader-subtitle')).toContainText('Chapter')

  await page.getByTestId('reader-back').click()
  await page.getByTestId('library-fulltext-button').click()
  await page.getByTestId('fulltext-input').fill('PDF Page 2')
  const pdfResult = page
    .locator('section')
    .filter({ hasText: 'fulltext-document' })
    .getByTestId('fulltext-result')
    .first()
  await expect(pdfResult).toBeVisible()
  await pdfResult.click()
  await expect(page.getByTestId('reader-back')).toBeVisible()
  await expect(page.getByTestId('pdf-page-input')).toHaveValue('2')
  await expect(page.getByTestId('reader-subtitle')).toContainText('Page 2')
})
