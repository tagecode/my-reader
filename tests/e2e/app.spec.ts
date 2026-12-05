import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import {
  bookCard,
  cleanDataDir,
  createDataDir,
  importPaths,
  launchApp,
  openBookByCard,
} from './support'
import { writeTxtFixture } from './fixtures'

/**
 * My Reader 最小 Electron E2E：
 * - 覆盖导入（含错误码）、书库展示、TXT 阅读、进度保存/恢复、主题与语言切换。
 * - 只依赖 data-testid，不依赖界面文案，三种语言下都能跑。
 * - 需要先 `pnpm build`（生成 dist/ 与 dist-electron/）。
 */

test.describe.configure({ mode: 'serial' })

test.describe('My Reader Electron', () => {
  let app: ElectronApplication
  let page: Page
  let dataDir: string
  let txtPath: string
  let unsupportedPath: string
  let bookId: string

  test.beforeAll(async () => {
    dataDir = createDataDir('app')
    txtPath = writeTxtFixture(dataDir, 'e2e-sample.txt')
    unsupportedPath = path.join(dataDir, 'unsupported.md')
    fs.writeFileSync(unsupportedPath, '# not a book\n', 'utf8')

    ;({ app, page } = await launchApp(dataDir))
  })

  test.afterAll(async () => {
    await app?.close()
    cleanDataDir(dataDir)
  })

  test('empty library, import returns stable error codes', async () => {
    await expect(page.getByTestId('library-empty')).toBeVisible()

    const result = await importPaths(page, [txtPath])
    const duplicate = await importPaths(page, [txtPath])
    const invalid = await importPaths(page, [unsupportedPath])

    expect(result.imported).toHaveLength(1)
    expect(result.errors).toHaveLength(0)
    expect(duplicate.errors[0]?.code).toBe('DUPLICATE')
    expect(invalid.errors[0]?.code).toBe('UNSUPPORTED_FORMAT')
    // 主进程不得再返回中文硬编码文案
    expect(JSON.stringify(invalid)).not.toContain('不支持')

    // 受控文件访问：未入库路径必须被拒绝
    const denied = await page.evaluate(async (outside) => {
      try {
        await window.electronAPI.readFileBase64(outside)
        return 'allowed'
      } catch (error) {
        return String(error)
      }
    }, unsupportedPath)
    expect(denied).toContain('BOOK_ACCESS_DENIED')

    bookId = result.imported[0]!
  })

  test('imported TXT appears in the library and opens in the reader', async () => {
    await page.reload()
    const card = bookCard(page, bookId)
    await expect(card).toBeVisible({ timeout: 20_000 })
    await expect(card).toContainText('e2e-sample')

    await openBookByCard(page, bookId)

    const scroller = page.getByTestId('txt-scroll')
    await expect(scroller).toBeVisible({ timeout: 20_000 })
    await expect(scroller).toContainText('Line 001')
  })

  test('progress is flushed when leaving before the debounce elapses', async () => {
    const scroller = page.getByTestId('txt-scroll')
    await scroller.evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    await page.waitForTimeout(100)

    // 不等 400ms 防抖，直接返回书库：卸载时必须 flush 待写入进度
    await page.getByTestId('reader-back').click()
    await expect(page.getByTestId('library-page')).toBeVisible()

    await expect
      .poll(
        async () => {
          const progress = await page.evaluate(
            (id) => window.electronAPI.getProgress(id),
            bookId,
          )
          return progress?.progress_percent ?? 0
        },
        { timeout: 10_000 },
      )
      .toBeGreaterThan(50)
  })

  test('reopening the book restores the scroll position', async () => {
    await openBookByCard(page, bookId)

    const scroller = page.getByTestId('txt-scroll')
    await expect(scroller).toBeVisible({ timeout: 20_000 })
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollTop), { timeout: 10_000 })
      .toBeGreaterThan(0)

    await page.getByTestId('reader-back').click()
  })

  test('theme toggle updates the document and persists', async () => {
    await page.getByTestId('nav-settings').click()
    const darkButton = page.getByTestId('theme-dark')
    await expect(darkButton).toBeVisible()

    await darkButton.click()
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.classList.contains('dark')),
      )
      .toBe(true)
    await expect
      .poll(() =>
        page.evaluate(async () => (await window.electronAPI.getSettings()).theme),
      )
      .toBe('dark')

    await page.getByTestId('theme-light').click()
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.classList.contains('dark')),
      )
      .toBe(false)
  })

  test('interface language switches without restarting', async () => {
    await page.getByTestId('settings-tab-general').click()
    await page.getByTestId('locale-zh-TW').click()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.lang))
      .toBe('zh-TW')

    await page.getByTestId('locale-en').click()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.lang))
      .toBe('en')
  })

  test('update panel reports unsupported in unpackaged builds', async () => {
    await page.getByTestId('nav-settings').click()
    await page.getByTestId('settings-tab-general').click()

    const status = page.getByTestId('update-status')
    await expect(status).toBeVisible()
    await expect(status).toHaveAttribute('data-state', 'idle')

    // 未打包时不得访问网络，直接返回 dev 原因
    await page.getByTestId('update-check').click()
    await expect(status).toHaveAttribute('data-state', 'unsupported')
  })
})
