import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import {
  bookCard,
  cleanDataDir,
  createDataDir,
  importPaths,
  launchApp,
  libraryCards,
  openBookByCard,
} from './support'
import { writeTxtFixture } from './fixtures'

/**
 * 书库交互验收：搜索、排序、筛选、收藏、最近阅读、移除、布局切换、对话框导入。
 * 全部通过预置 TXT 书籍驱动，不依赖真实文件对话框。
 */
test.describe.configure({ mode: 'serial' })

test.describe('Library interactions', () => {
  let app: ElectronApplication
  let page: Page
  let dataDir: string
  let alphaId = ''
  let betaId = ''
  let gammaId = ''

  const allBooks = async () => {
    const books = await page.evaluate(() => window.electronAPI.listBooks())
    return books
  }

  const idByTitle = async (title: string) => {
    const books = await allBooks()
    const book = books.find((item) => item.title === title)
    expect(book, `book ${title} should exist`).toBeTruthy()
    return book!.id
  }

  const chooseFilter = async (testId: string, value: string) => {
    const trigger = page.getByTestId(testId)
    await trigger.click()
    const option = page.getByTestId(`${testId}-option-${value}`)
    await expect(option).toBeVisible({ timeout: 5_000 })
    await option.click()
    await expect(option).toHaveCount(0)
  }

  const resetFilters = async () => {
    await chooseFilter('library-format', 'all')
    await chooseFilter('library-status', 'all')
    await chooseFilter('library-sort', 'recentImport')
  }

  test.beforeAll(async () => {
    dataDir = createDataDir('library')
    const alpha = writeTxtFixture(dataDir, 'alpha.txt')
    const beta = writeTxtFixture(dataDir, 'beta.txt')
    const gamma = writeTxtFixture(dataDir, 'gamma.txt')
    ;({ app, page } = await launchApp(dataDir))

    const result = await importPaths(page, [alpha, beta, gamma])
    expect(result.errors).toHaveLength(0)
    await page.reload()
    await expect(libraryCards(page)).toHaveCount(3, { timeout: 20_000 })

    alphaId = await idByTitle('alpha')
    betaId = await idByTitle('beta')
    gammaId = await idByTitle('gamma')
  })

  test.afterAll(async () => {
    await app?.close()
    cleanDataDir(dataDir)
  })

  test('search narrows the list', async () => {
    await page.getByTestId('library-search').fill('alpha')
    await expect
      .poll(() => libraryCards(page).count(), { timeout: 10_000 })
      .toBe(1)
    await expect(libraryCards(page).first()).toContainText('alpha')
    await page.getByTestId('library-search').fill('')
    await expect
      .poll(() => libraryCards(page).count(), { timeout: 10_000 })
      .toBe(3)
  })

  test('sorting and filtering shape the list', async () => {
    await chooseFilter('library-sort', 'title')
    await expect
      .poll(() => libraryCards(page).first().innerText(), { timeout: 10_000 })
      .toContain('alpha')

    await chooseFilter('library-format', 'epub')
    await expect
      .poll(() => page.getByTestId('library-section').count(), { timeout: 10_000 })
      .toBe(0)
    await resetFilters()
  })

  test('favorite can be toggled and filtered', async () => {
    await bookCard(page, betaId).getByTestId('book-favorite').click()
    await expect
      .poll(() =>
        bookCard(page, betaId).getByTestId('book-favorite').getAttribute('aria-pressed'),
      )
      .toBe('true')

    await chooseFilter('library-status', 'favorite')
    await expect
      .poll(() => libraryCards(page).count(), { timeout: 10_000 })
      .toBe(1)
    await expect(libraryCards(page).first()).toContainText('beta')
    await resetFilters()
  })

  test('recent reading section appears and can be cleared', async () => {
    await openBookByCard(page, alphaId)
    await expect(page.getByTestId('txt-scroll')).toBeVisible({ timeout: 20_000 })
    await page.getByTestId('reader-back').click()

    await expect(page.getByTestId('recent-section')).toBeVisible({ timeout: 10_000 })
    await page.getByTestId('recent-section').getByTestId('book-clear-recent').first().click()
    await expect
      .poll(() => page.getByTestId('recent-section').count(), { timeout: 10_000 })
      .toBe(0)
  })

  test('remove asks for confirmation and deletes the book', async () => {
    await bookCard(page, gammaId).getByTestId('book-remove').click()
    await page.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect
      .poll(() => libraryCards(page).count(), { timeout: 10_000 })
      .toBe(2)
  })

  test('layout can be switched from settings', async () => {
    await page.getByTestId('nav-settings').click()
    await page.getByTestId('settings-tab-general').click()
    await page.getByTestId('library-layout-grid').click()
    await page.getByTestId('nav-library').click()

    await expect(page.getByTestId('library-books')).toHaveAttribute('data-view', 'grid', {
      timeout: 10_000,
    })
  })

  test('import through the native dialog is reported in the library', async () => {
    const delta = writeTxtFixture(dataDir, 'delta.txt')
    // 覆写主进程的 dialog 模块方法，避免弹出真实系统对话框
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] })
    }, delta)

    await page.getByTestId('import-button').click()
    await expect
      .poll(() => libraryCards(page).count(), { timeout: 20_000 })
      .toBe(3)
    await expect(libraryCards(page).filter({ hasText: 'delta' })).toHaveCount(1)
  })
})
