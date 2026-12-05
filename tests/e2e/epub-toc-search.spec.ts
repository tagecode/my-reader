import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeEpubFixture } from './fixtures'
import {
  cleanDataDir,
  createDataDir,
  importPaths,
  launchApp,
  openBookByCard,
} from './support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let bookId: string

test.beforeAll(async () => {
  dataDir = createDataDir('e2e-toc-search')
  // 60 章超过 TOC_SEARCH_THRESHOLD(50)，侧栏会出现目录搜索框
  const epubPath = await writeEpubFixture(dataDir, 'many-chapters.epub', {
    chapters: 60,
  })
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

test('filters the TOC and jumps to a chapter', async () => {
  await openBookByCard(page, bookId)
  await page.getByTestId('reader-sidebar').click()

  const search = page.getByTestId('toc-search')
  await expect(search).toBeVisible()

  await search.fill('Chapter 042')
  const target = page.getByRole('button', { name: 'Chapter 042', exact: true })
  await expect(target).toBeVisible()
  await target.click()

  await expect(page.getByTestId('reader-subtitle')).toContainText('Chapter 042')

  // 清空搜索后目录恢复完整
  await search.fill('')
  await expect(
    page.getByRole('button', { name: 'Chapter 001', exact: true }),
  ).toBeVisible()
})
