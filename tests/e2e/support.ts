import { _electron as electron } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export interface ImportResult {
  imported: string[]
  errors: { path: string; code: string }[]
}

export interface E2EBook {
  id: string
  title: string
  format: 'epub' | 'txt' | 'pdf'
  file_path: string
  file_size: number
  description?: string | null
  tags?: { id: string; name: string }[]
  is_favorite?: number
  progress_percent?: number
}

export interface E2ETag {
  id: string
  name: string
  count: number
}

export interface E2EProgress {
  progress_percent: number
  position: string
}

export interface E2EUpdateStatus {
  state: string
  reason?: string
  currentVersion: string
}

export interface E2EBookmark {
  id: string
  book_id: string
  label: string
  position: string
  progress_percent: number | null
}

export interface E2EBridge {
  importPaths(paths: string[]): Promise<ImportResult>
  importFolder(folderPath: string): Promise<ImportResult>
  updateBookMetadata(
    bookId: string,
    input: {
      title: string
      author: string | null
      description: string | null
    },
  ): Promise<
    | { ok: true; book: E2EBook }
    | { ok: false; error: 'NOT_FOUND' | 'INVALID' | 'UNKNOWN' }
  >
  listTags(): Promise<E2ETag[]>
  setBookTags(
    bookId: string,
    names: string[],
  ): Promise<
    | { ok: true; tags: { id: string; name: string }[] }
    | { ok: false; error: 'NOT_FOUND' | 'UNKNOWN' }
  >
  renameTag(
    tagId: string,
    name: string,
  ): Promise<
    | { ok: true; tag: { id: string; name: string } }
    | {
        ok: false
        error: 'NOT_FOUND' | 'DUPLICATE' | 'INVALID' | 'UNKNOWN'
      }
  >
  deleteTag(tagId: string): Promise<{ ok: boolean }>
  readFileBase64(filePath: string): Promise<string>
  getProgress(bookId: string): Promise<E2EProgress | null>
  saveProgress(
    bookId: string,
    position: Record<string, unknown>,
    progressPercent: number,
  ): Promise<void>
  touchLastRead(bookId: string): Promise<unknown>
  clearRecentReading(bookId: string): Promise<boolean>
  listRecentBooks(limit?: number): Promise<E2EBook[]>
  setBookFavorite(bookId: string, favorite: boolean): Promise<void>
  listBookmarks(bookId: string): Promise<E2EBookmark[]>
  createBookmark(
    bookId: string,
    label: string,
    position: string,
    progressPercent?: number,
  ): Promise<E2EBookmark>
  removeBookmark(id: string): Promise<void>
  getSettings(): Promise<Record<string, string>>
  setSetting(key: string, value: string): Promise<Record<string, string>>
  resetSettings(): Promise<Record<string, string>>
  getDataPath(): Promise<string>
  listBooks(query?: unknown): Promise<E2EBook[]>
  getBook(bookId: string): Promise<E2EBook | null>
  removeBook(bookId: string): Promise<void>
  toFileUrl(filePath: string): Promise<string | null>
  getCover(bookId: string): Promise<string | null>
  readTxtChunk(
    filePath: string,
    encoding: string,
    byteOffset: number,
    maxBytes?: number,
  ): Promise<{
    text: string
    encoding: string
    byteOffset: number
    byteLength: number
    totalBytes: number
    hasMore: boolean
  }>
  detectTxtEncoding(filePath: string): Promise<string>
  getTxtToc(
    filePath: string,
    encoding: string,
  ): Promise<{ title: string; byteOffset: number; line: number }[]>
  getUpdateStatus(): Promise<E2EUpdateStatus>
  checkForUpdates(): Promise<E2EUpdateStatus>
}

declare global {
  interface Window {
    electronAPI: E2EBridge
  }
}

export function createDataDir(tag: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `myreader-${tag}-`))
}

export function cleanDataDir(dir: string | undefined): void {
  if (!dir) return
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
}

/** 继承当前环境，但去掉会让 Electron 进入 Node 模式/干扰启动的变量。 */
export function testEnv(
  dataDir: string,
  extra: Record<string, string> = {},
): Record<string, string> {
  const env: Record<string, string> = { MYREADER_TEST_DATA: dataDir, ...extra }
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue
    if (key === 'ELECTRON_RUN_AS_NODE' || key === 'NODE_OPTIONS') continue
    if (/^(ELECTRON_|MYREADER_)/.test(key)) continue
    env[key] = value
  }
  return env
}

export async function launchApp(
  dataDir: string,
  extraEnv: Record<string, string> = {},
  extraArgs: string[] = [],
): Promise<{ app: ElectronApplication; page: Page }> {
  const args = [
    path.join(process.cwd(), 'dist-electron', 'main.js'),
    // 固定界面语言，避免依赖 CI 机器的系统语言
    '--lang=en-US',
    ...extraArgs,
  ]
  if (process.platform === 'linux') args.push('--no-sandbox', '--disable-gpu')

  const app = await electron.launch({
    args,
    cwd: process.cwd(),
    env: testEnv(dataDir, extraEnv),
  })
  const page = await app.firstWindow()
  // 通过 argv 打开书籍时应用会直接进入阅读器，书库页可能只闪现一瞬。
  await page
    .locator('[data-testid="library-page"], [data-testid="reader-back"]')
    .first()
    .waitFor({ state: 'visible', timeout: 30_000 })
  return { app, page }
}

export async function importPaths(
  page: Page,
  paths: string[],
): Promise<ImportResult> {
  return page.evaluate(
    (list) => window.electronAPI.importPaths(list),
    paths,
  )
}

/** 书库列表区域内的书籍卡片（排除「最近阅读」区的重复卡片）。 */
export function libraryCards(page: Page) {
  return page.locator(
    '[data-testid="library-section"] [data-testid="book-card"]',
  )
}

export function bookCard(page: Page, bookId: string) {
  return page.locator(
    `[data-testid="library-books"] [data-testid="book-card"][data-book-id="${bookId}"]`,
  )
}

export async function openBookByCard(page: Page, bookId: string) {
  await bookCard(page, bookId).getByTestId('book-read').click()
}

/**
 * foliate-js 的 iframe 位于 closed shadow root 内，选择器无法穿透；
 * 但 CDP 的 frame tree 仍会枚举它，因此从 page.frames() 里按内容查找。
 */
export async function epubFrameText(page: Page): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const texts: string[] = []
    for (const frame of page.frames()) {
      if (frame === page.mainFrame()) continue
      try {
        const text = await frame.evaluate(() => document.body?.innerText ?? '')
        if (text.trim().length > 0) texts.push(text)
      } catch {
        // frame 可能正在导航，忽略后重试
      }
    }
    if (texts.length > 0) return texts.join('\n')
    await page.waitForTimeout(250)
  }
  return ''
}
