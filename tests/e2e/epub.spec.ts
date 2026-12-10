import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import {
  bookCard,
  cleanDataDir,
  createDataDir,
  epubFrameText,
  importPaths,
  launchApp,
  openBookByCard,
} from './support'
import { writeEpubFixture } from './fixtures'

/**
 * EPUB 阅读验收：正文渲染、目录跳转、键盘翻页、进度保存与恢复。
 * 正文位于 foliate-js 的 closed shadow root 内，只能通过 frame tree 读取。
 */
test.describe.configure({ mode: 'serial' })

test.describe('EPUB reading', () => {
  let app: ElectronApplication
  let page: Page
  let dataDir: string
  let bookId = ''

  const subtitle = () => page.getByTestId('reader-subtitle')
  const progress = async () => {
    const saved = await page.evaluate(
      (id) => window.electronAPI.getProgress(id),
      bookId,
    )
    return saved?.progress_percent ?? 0
  }

  test.beforeAll(async () => {
    dataDir = createDataDir('epub')
    const epub = await writeEpubFixture(dataDir)
    ;({ app, page } = await launchApp(dataDir))

    const result = await importPaths(page, [epub])
    expect(result.errors).toHaveLength(0)
    await page.reload()

    const books = await page.evaluate(() => window.electronAPI.listBooks())
    const book = books.find((item) => item.title === 'E2E EPUB Fixture')
    expect(book, 'EPUB metadata title should be imported').toBeTruthy()
    bookId = book!.id

    await openBookByCard(page, bookId)
  })

  test.afterAll(async () => {
    await app?.close()
    cleanDataDir(dataDir)
  })

  test('renders the first chapter', async () => {
    await expect(page.getByTestId('epub-host')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('epub-loading')).toBeHidden({ timeout: 30_000 })

    await expect
      .poll(async () => await epubFrameText(page), { timeout: 30_000 })
      .toContain('E2E EPUB CH1')
    await expect
      .poll(async () => await epubFrameText(page), { timeout: 30_000 })
      .toContain('Chapter One')
  })

  test('toc jump and keyboard paging move through the book', async () => {
    await page.getByTestId('reader-sidebar').click()
    await page.getByRole('button', { name: 'Chapter Two' }).click()

    await expect.poll(async () => await subtitle().innerText(), {
      timeout: 20_000,
    }).toContain('Chapter Two')
    await expect
      .poll(async () => await epubFrameText(page), { timeout: 20_000 })
      .toContain('E2E EPUB CH2')

    const before = await progress()
    // 侧栏打开时正文上方有半透明遮罩，先关闭侧栏再用键盘翻页
    await page.getByRole('button', { name: 'Close', exact: true }).click()
    await page.keyboard.press('ArrowRight')
    await expect.poll(progress, { timeout: 15_000 }).toBeGreaterThan(before)
  })

  test('progress survives leaving and reopening the book', async () => {
    await expect.poll(progress, { timeout: 15_000 }).toBeGreaterThan(0)

    await page.getByTestId('reader-back').click()
    await expect(page.getByTestId('library-page')).toBeVisible()
    await expect(bookCard(page, bookId)).toBeVisible({ timeout: 20_000 })

    await openBookByCard(page, bookId)
    await expect(page.getByTestId('epub-host')).toBeVisible({ timeout: 30_000 })
    await expect
      .poll(async () => await subtitle().innerText(), { timeout: 30_000 })
      .toContain('Chapter Two')
  })
})
