import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import {
  bookCard,
  cleanDataDir,
  createDataDir,
  importPaths,
  launchApp,
  openBookByCard,
} from './support'
import { writePdfFixture } from './fixtures'

/**
 * PDF 阅读验收：页码显示、缩放、设置浮层不挤压版面、输入跳页、重开恢复。
 * pdf.js 按需渲染页面，断言前需要等待目标页 canvas 出现。
 */
test.describe.configure({ mode: 'serial' })

test.describe('PDF reading', () => {
  let app: ElectronApplication
  let page: Page
  let dataDir: string
  let bookId = ''

  const subtitle = () => page.getByTestId('reader-subtitle')
  const zoomLabel = () => page.getByTestId('pdf-zoom')

  const savedPosition = async () => {
    const saved = await page.evaluate(
      (id) => window.electronAPI.getProgress(id),
      bookId,
    )
    return JSON.parse(saved?.position ?? '{}') as { page?: number; scale?: number }
  }

  test.beforeAll(async () => {
    dataDir = createDataDir('pdf')
    const pdf = writePdfFixture(dataDir)
    ;({ app, page } = await launchApp(dataDir))

    const result = await importPaths(page, [pdf])
    expect(result.errors).toHaveLength(0)
    await page.reload()

    const books = await page.evaluate(() => window.electronAPI.listBooks())
    bookId = books.find((item) => item.title === 'e2e-document')!.id
    await openBookByCard(page, bookId)
  })

  test.afterAll(async () => {
    await app?.close()
    cleanDataDir(dataDir)
  })

  test('shows the page count and zooms in and out', async () => {
    await expect(page.getByTestId('pdf-scroll')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('pdf-page-total')).toContainText('3', {
      timeout: 30_000,
    })
    await expect.poll(async () => await subtitle().innerText()).toContain('Page 1')

    await expect(zoomLabel()).toHaveText('120%')
    await page.getByTestId('pdf-zoom-in').click()
    await expect.poll(() => zoomLabel().innerText()).toBe('130%')
    await page.getByTestId('pdf-zoom-out').click()
    await expect.poll(() => zoomLabel().innerText()).toBe('120%')
  })

  test('settings panel docks beside the page without covering it', async () => {
    const before = await page.getByTestId('pdf-scroll').boundingBox()
    expect(before).toBeTruthy()

    await page.getByTestId('reader-settings').click()
    await expect(page.getByText('Reading settings')).toBeVisible()
    const after = await page.getByTestId('pdf-scroll').boundingBox()
    expect(after).toBeTruthy()

    // The panel is part of the layout, so the page area narrows instead of being covered.
    expect(after!.width).toBeLessThan(before!.width - 200)
    expect(after!.height).toBeCloseTo(before!.height, 0)

    await page.getByTestId('reader-settings').click()
    await expect(page.getByText('Reading settings')).toBeHidden()
    const restored = await page.getByTestId('pdf-scroll').boundingBox()
    expect(restored!.width).toBeCloseTo(before!.width, 0)
  })

  test('jumping to a page updates the label and saved position', async () => {
    await page.getByTestId('pdf-page-input').fill('3')
    await page.getByTestId('pdf-page-input').press('Enter')

    await expect.poll(async () => await subtitle().innerText(), {
      timeout: 20_000,
    }).toContain('Page 3')
    await expect(page.locator('[data-page-wrapper="3"] canvas')).toBeVisible({
      timeout: 20_000,
    })
    await expect.poll(async () => (await savedPosition()).page, {
      timeout: 15_000,
    }).toBe(3)
  })

  test('page and zoom are restored after reopening', async () => {
    await page.getByTestId('reader-back').click()
    await expect(bookCard(page, bookId)).toBeVisible({ timeout: 20_000 })

    await openBookByCard(page, bookId)
    await expect.poll(async () => await subtitle().innerText(), {
      timeout: 30_000,
    }).toContain('Page 3')
    await expect(zoomLabel()).toHaveText('120%')
  })

  test('navigates the PDF outline and switches fit modes', async () => {
    await page.getByTestId('reader-sidebar').click()
    await expect(page.getByTestId('sidebar-tab-toc')).toBeVisible()
    await page.getByText('Chapter One', { exact: true }).click()
    await expect(page.getByTestId('pdf-page-input')).toHaveValue('1')

    await page.getByTestId('pdf-fit-page').click()
    await expect(page.getByTestId('pdf-fit-page')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect.poll(() => zoomLabel().innerText()).not.toBe('120%')

    await page.getByTestId('pdf-actual-size').click()
    await expect(zoomLabel()).toHaveText('100%')
  })
})
