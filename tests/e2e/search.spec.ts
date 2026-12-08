import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import {
  cleanDataDir,
  createDataDir,
  epubFrameText,
  importPaths,
  launchApp,
  openBookByCard,
} from './support'
import {
  writeEpubFixture,
  writePdfFixture,
  writeTxtFixture,
} from './fixtures'

test.describe.configure({ mode: 'serial' })

test.describe('In-book search', () => {
  let app: ElectronApplication
  let page: Page
  let dataDir: string
  let txtId = ''
  let epubId = ''
  let pdfId = ''

  const openSearch = async () => {
    await page.getByTestId('reader-search').click()
    const input = page.getByTestId('reader-search-input')
    await expect(input).toBeVisible()
    return input
  }

  test.beforeAll(async () => {
    dataDir = createDataDir('search')
    const txt = writeTxtFixture(dataDir, 'search-sample.txt')
    const epub = await writeEpubFixture(dataDir, 'search-book.epub')
    const pdf = writePdfFixture(dataDir, 'search-document.pdf')
    ;({ app, page } = await launchApp(dataDir))
    await importPaths(page, [txt, epub, pdf])
    await page.reload()
    await page.getByTestId('library-page').waitFor()

    const books = await page.evaluate(() => window.electronAPI.listBooks())
    txtId = books.find((book) => book.title === 'search-sample')!.id
    epubId = books.find((book) => book.title === 'E2E EPUB Fixture')!.id
    pdfId = books.find((book) => book.title === 'search-document')!.id
  })

  test.afterAll(async () => {
    await app.close()
    cleanDataDir(dataDir)
  })

  test('finds TXT matches, jumps to them and highlights the query', async () => {
    await openBookByCard(page, txtId)
    await expect(page.getByTestId('txt-content')).toBeVisible()

    const input = await openSearch()
    await input.fill('Line 042')

    const results = page.getByTestId('search-result')
    await expect(results).toHaveCount(1)
    await expect(results.first()).toContainText('Line 042')
    await results.first().click()

    // The panel stays docked so readers can step through further matches.
    await expect(page.getByTestId('reader-search-input')).toBeVisible()
    const marks = page.locator('[data-testid="txt-content"] mark')
    await expect(marks.first()).toHaveText(/Line 042/i)
    await expect(page.getByTestId('txt-content')).toContainText('Line 043')
  })

  test('shows an empty state when nothing matches', async () => {
    const input = await openSearch()
    await input.fill('zzzz-not-in-this-book')
    await expect(page.getByText(/No matches for/)).toBeVisible()
    await page.getByTestId('reader-search-clear').click()
    await expect(page.getByText('Search inside this book')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('reader-search-input')).toBeHidden()
    await page.getByTestId('reader-back').click()
    await expect(page.getByTestId('library-page')).toBeVisible()
  })

  test('searches EPUB chapters and jumps to the selected hit', async () => {
    await openBookByCard(page, epubId)
    await expect(page.getByTestId('reader-subtitle')).toBeVisible()

    const input = await openSearch()
    await input.fill('CH2 paragraph 27')

    const results = page.getByTestId('search-result')
    await expect(results.first()).toBeVisible({ timeout: 30_000 })
    await expect(results.first()).toContainText('E2E EPUB CH2 paragraph 27')
    await results.first().click()

    await expect
      .poll(() => epubFrameText(page), { timeout: 15_000 })
      .toContain('E2E EPUB CH2 paragraph 27')

    await page.getByTestId('reader-back').click()
    await expect(page.getByTestId('library-page')).toBeVisible()
  })

  test('searches PDF text and jumps to the matching page', async () => {
    await openBookByCard(page, pdfId)
    await expect(page.getByTestId('pdf-page-input')).toBeVisible()

    const input = await openSearch()
    await input.fill('Page 2')
    const results = page.getByTestId('search-result')
    await expect(results.first()).toBeVisible({ timeout: 20_000 })
    await expect(results.first()).toContainText('E2E PDF Page 2')
    await results.first().click()

    await expect(page.getByTestId('pdf-page-input')).toHaveValue('2')
  })
})
