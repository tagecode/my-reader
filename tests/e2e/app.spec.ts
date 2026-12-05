import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * My Reader 最小 Electron E2E：
 * - 覆盖导入（含错误码）、书库展示、TXT 阅读、进度保存/恢复、主题与语言切换。
 * - 只依赖 data-testid，不依赖界面文案，三种语言下都能跑。
 * - 需要先 `pnpm build`（生成 dist/ 与 dist-electron/）。
 */

interface ImportResult {
  imported: string[]
  errors: { path: string; code: string }[]
}

interface E2EBridge {
  importPaths(paths: string[]): Promise<ImportResult>
  readFileBase64(filePath: string): Promise<string>
  getProgress(
    bookId: string,
  ): Promise<{ progress_percent: number; position: string } | null>
  getSettings(): Promise<Record<string, string>>
}

declare global {
  interface Window {
    electronAPI: E2EBridge
  }
}

const SAMPLE_LINES = 200
const SAMPLE_TEXT = Array.from(
  { length: SAMPLE_LINES },
  (_, i) => `Line ${String(i + 1).padStart(3, '0')} e2e sample content`,
).join('\n')

test.describe.configure({ mode: 'serial' })

test.describe('My Reader Electron', () => {
  let app: ElectronApplication
  let page: Page
  let dataDir: string
  let txtPath: string
  let unsupportedPath: string
  let bookId: string

  test.beforeAll(async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'myreader-e2e-'))
    txtPath = path.join(dataDir, 'e2e-sample.txt')
    unsupportedPath = path.join(dataDir, 'unsupported.md')
    fs.writeFileSync(txtPath, `${SAMPLE_TEXT}\n`, 'utf8')
    fs.writeFileSync(unsupportedPath, '# not a book\n', 'utf8')

    const args = [
      path.join(process.cwd(), 'dist-electron', 'main.js'),
      // 固定界面语言，避免依赖 CI 机器的系统语言
      '--lang=en-US',
    ]
    if (process.platform === 'linux') args.push('--no-sandbox', '--disable-gpu')

    // 部分本地/CI 环境会预设 ELECTRON_RUN_AS_NODE（如 Electron 单测脚本），
    // 这里必须去掉，否则 Electron 会以 Node 模式启动并拒绝 Chromium 调试参数。
    const env: Record<string, string> = { MYREADER_TEST_DATA: dataDir }
    for (const [key, value] of Object.entries(process.env)) {
      if (value === undefined) continue
      if (key === 'ELECTRON_RUN_AS_NODE' || key === 'NODE_OPTIONS') continue
      env[key] = value
    }

    app = await electron.launch({
      args,
      cwd: process.cwd(),
      env,
    })
    page = await app.firstWindow()
    await expect(page.locator('[data-testid="library-page"]')).toBeVisible({
      timeout: 30_000,
    })
  })

  test.afterAll(async () => {
    await app?.close()
    if (dataDir) {
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5 })
    }
  })

  test('empty library, import returns stable error codes', async () => {
    await expect(page.locator('[data-testid="library-empty"]')).toBeVisible()

    const result = await page.evaluate(
      async ({ good, bad }) => {
        const api = window.electronAPI
        const ok = await api.importPaths([good])
        const duplicate = await api.importPaths([good])
        const invalid = await api.importPaths([bad])
        return { ok, duplicate, invalid }
      },
      { good: txtPath, bad: unsupportedPath },
    )

    expect(result.ok.imported).toHaveLength(1)
    expect(result.ok.errors).toHaveLength(0)
    expect(result.duplicate.errors[0]?.code).toBe('DUPLICATE')
    expect(result.invalid.errors[0]?.code).toBe('UNSUPPORTED_FORMAT')
    // 主进程不得再返回中文硬编码文案
    expect(JSON.stringify(result.invalid)).not.toContain('不支持')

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

    bookId = result.ok.imported[0]!
  })

  test('imported TXT appears in the library and opens in the reader', async () => {
    await page.reload()
    const card = page.locator(
      `[data-testid="book-card"][data-book-id="${bookId}"]`,
    )
    await expect(card).toBeVisible({ timeout: 20_000 })
    await expect(card).toContainText('e2e-sample')

    await card.getByRole('button').first().click()

    const scroller = page.locator('[data-testid="txt-scroll"]')
    await expect(scroller).toBeVisible({ timeout: 20_000 })
    await expect(scroller).toContainText('Line 001')
  })

  test('progress is flushed when leaving before the debounce elapses', async () => {
    const scroller = page.locator('[data-testid="txt-scroll"]')
    await scroller.evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    await page.waitForTimeout(100)

    // 不等 400ms 防抖，直接返回书库：卸载时必须 flush 待写入进度
    await page.locator('[data-testid="reader-back"]').click()
    await expect(page.locator('[data-testid="library-page"]')).toBeVisible()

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
    const card = page.locator(
      `[data-testid="book-card"][data-book-id="${bookId}"]`,
    )
    await card.getByRole('button').first().click()

    const scroller = page.locator('[data-testid="txt-scroll"]')
    await expect(scroller).toBeVisible({ timeout: 20_000 })
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollTop), { timeout: 10_000 })
      .toBeGreaterThan(0)

    await page.locator('[data-testid="reader-back"]').click()
  })

  test('theme toggle updates the document and persists', async () => {
    await page.locator('[data-testid="nav-settings"]').click()
    const darkButton = page.locator('[data-testid="theme-dark"]')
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

    await page.locator('[data-testid="theme-light"]').click()
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.classList.contains('dark')),
      )
      .toBe(false)
  })

  test('interface language switches without restarting', async () => {
    await page.locator('[data-testid="settings-tab-general"]').click()
    await page.locator('[data-testid="locale-zh-TW"]').click()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.lang))
      .toBe('zh-TW')

    await page.locator('[data-testid="locale-en"]').click()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.lang))
      .toBe('en')
  })

  test('update panel reports unsupported in unpackaged builds', async () => {
    await page.locator('[data-testid="nav-settings"]').click()
    await page.locator('[data-testid="settings-tab-general"]').click()

    const status = page.locator('[data-testid="update-status"]')
    await expect(status).toBeVisible()
    await expect(status).toHaveAttribute('data-state', 'idle')

    // 未打包时不得访问网络，直接返回 dev 原因
    await page.locator('[data-testid="update-check"]').click()
    await expect(status).toHaveAttribute('data-state', 'unsupported')
  })
})
