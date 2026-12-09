import { BrowserWindow, dialog, ipcMain } from 'electron'
import fs from 'node:fs/promises'
import {
  deleteTag,
  getBookById,
  listBooks,
  listRecentBooks,
  listTags,
  removeBook,
  renameTag,
  setBookFavorite,
  setBookTags,
  updateBookCoverPath,
  updateBookMetadata,
  type BookMetadataInput,
} from '../db/books'
import { addReadingTime, getReadingStats } from '../db/stats'
import {
  createBookmark,
  listBookmarks,
  removeBookmark,
} from '../db/bookmarks'
import { readCoverBase64, removeCover, saveCover } from '../services/covers'
import { getDbPath, initDatabase } from '../db/index'
import { getProgress, saveProgress, touchLastRead, clearRecentReading } from '../db/progress'
import {
  clearBookReaderSettings,
  getBookReaderSettings,
  setBookReaderSettings,
  type BookReaderSettings,
} from '../db/book-settings'
import {
  getAllSettings,
  resetSettings,
  setSetting,
} from '../db/settings'
import { importBooksFromPaths, importFolderFromPath } from '../services/import'
import {
  getSearchStatus,
  indexMissingBooks,
  removeBookFromSearchIndex,
  searchLibrary,
} from '../services/search-index'
import { assertBookFileAccess } from '../services/book-access'
import {
  detectTxtEncoding,
  getTxtFileInfo,
  getTxtFileToc,
  readTxtChunk,
  readTxtFile,
  searchTxtFile,
} from '../services/txt'
import { toMyReaderUrl } from '../protocol'

const SUPPORTED_EXTENSIONS = ['epub', 'txt', 'pdf', 'mobi', 'azw3', 'fb2', 'cbz']

export function registerIpcHandlers(): void {
  initDatabase()

  ipcMain.handle('app:getDataPath', () => getDbPath())

  ipcMain.handle('app:setWindowTitle', (_event, title: string) => {
    const win =
      BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    if (win && typeof title === 'string' && title.length > 0) {
      win.setTitle(title)
    }
  })

  ipcMain.handle('books:list', (_event, query) => listBooks(query))

  ipcMain.handle('books:listRecent', (_event, limit?: number) =>
    listRecentBooks(typeof limit === 'number' ? limit : 8),
  )

  ipcMain.handle('books:get', (_event, id: string) => getBookById(id))

  ipcMain.handle('books:touchLastRead', (_event, id: string) => {
    touchLastRead(id)
    return true
  })

  ipcMain.handle('books:clearRecentReading', (_event, id: string) => {
    clearRecentReading(id)
    return true
  })

  ipcMain.handle('books:setFavorite', (_event, id: string, favorite: boolean) =>
    setBookFavorite(id, favorite),
  )

  ipcMain.handle('books:remove', async (_event, id: string) => {
    const book = getBookById(id)
    if (book?.cover_path) {
      await removeCover(book.cover_path)
    }
    removeBookFromSearchIndex(id)
    removeBook(id)
    return true
  })

  ipcMain.handle('books:getCover', async (_event, id: string) => {
    const book = getBookById(id)
    return readCoverBase64(book?.cover_path ?? null)
  })

  ipcMain.handle(
    'books:saveCover',
    async (_event, id: string, data: Uint8Array) => {
      const book = getBookById(id)
      if (!book) return false
      if (book.cover_path) {
        await removeCover(book.cover_path)
      }
      const coverPath = await saveCover(id, Buffer.from(data), 'jpg')
      updateBookCoverPath(id, coverPath)
      return true
    },
  )

  ipcMain.handle('books:importDialog', async (_event, filterName?: unknown) => {
    // 对话框过滤器名称由渲染层按当前语言传入，主进程不硬编码文案
    const name =
      typeof filterName === 'string' && filterName.trim().length > 0
        ? filterName
        : 'E-books'
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [{ name, extensions: SUPPORTED_EXTENSIONS }],
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { imported: [], errors: [] }
    }
    return importBooksFromPaths(result.filePaths)
  })

  ipcMain.handle('books:importPaths', (_event, paths: string[]) =>
    importBooksFromPaths(paths),
  )

  ipcMain.handle('books:importFolderDialog', async (_event, filterName?: unknown) => {
    const name =
      typeof filterName === 'string' && filterName.trim().length > 0
        ? filterName
        : 'Book folder'
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      filters: [{ name, extensions: SUPPORTED_EXTENSIONS }],
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { imported: [], errors: [] }
    }
    return importFolderFromPath(result.filePaths[0]!)
  })

  ipcMain.handle('books:importFolder', (_event, folderPath: string) =>
    importFolderFromPath(folderPath),
  )

  ipcMain.handle('books:updateMetadata', (_event, id: string, input: BookMetadataInput) => {
    try {
      const book = updateBookMetadata(id, input)
      return book
        ? { ok: true as const, book }
        : { ok: false as const, error: 'NOT_FOUND' as const }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return {
        ok: false as const,
        error: message === 'INVALID_TITLE' ? ('INVALID' as const) : ('UNKNOWN' as const),
      }
    }
  })

  ipcMain.handle('books:listTags', () => listTags())

  ipcMain.handle('books:setTags', (_event, id: string, names: string[]) => {
    try {
      return { ok: true as const, tags: setBookTags(id, names) }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return {
        ok: false as const,
        error: message === 'BOOK_NOT_FOUND' ? ('NOT_FOUND' as const) : ('UNKNOWN' as const),
      }
    }
  })

  ipcMain.handle('tags:rename', (_event, id: string, name: string) => {
    try {
      const tag = renameTag(id, name)
      return tag
        ? { ok: true as const, tag }
        : { ok: false as const, error: 'NOT_FOUND' as const }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return {
        ok: false as const,
        error: message.includes('UNIQUE')
          ? ('DUPLICATE' as const)
          : message === 'INVALID_TAG'
            ? ('INVALID' as const)
            : ('UNKNOWN' as const),
      }
    }
  })

  ipcMain.handle('tags:delete', (_event, id: string) => ({
    ok: deleteTag(id),
  }))

  ipcMain.handle('books:getReaderSettings', (_event, id: string) =>
    getBookReaderSettings(id),
  )

  ipcMain.handle(
    'books:setReaderSettings',
    (_event, id: string, settings: BookReaderSettings) => {
      try {
        return { ok: true as const, settings: setBookReaderSettings(id, settings) }
      } catch (err) {
        return {
          ok: false as const,
          error: err instanceof Error && err.message === 'BOOK_NOT_FOUND'
            ? ('NOT_FOUND' as const)
            : ('UNKNOWN' as const),
        }
      }
    },
  )

  ipcMain.handle('books:clearReaderSettings', (_event, id: string) => {
    clearBookReaderSettings(id)
  })

  ipcMain.handle('books:readFile', async (_event, filePath: string) => {
    const buffer = await fs.readFile(assertBookFileAccess(filePath))
    return buffer.toString('base64')
  })

  /** PDF 完整读入内存，避免自定义协议流式加载导致空白页 */
  ipcMain.handle('pdf:readBuffer', async (_event, filePath: string) => {
    const buffer = await fs.readFile(assertBookFileAccess(filePath))
    return Uint8Array.from(buffer)
  })

  ipcMain.handle('books:toFileUrl', (_event, filePath: string) =>
    toMyReaderUrl(assertBookFileAccess(filePath)),
  )

  ipcMain.handle('txt:detectEncoding', async (_event, filePath: string) => {
    const handle = await fs.open(assertBookFileAccess(filePath), 'r')
    try {
      const stat = await handle.stat()
      const size = Math.min(stat.size, 64 * 1024)
      const buf = Buffer.alloc(size)
      await handle.read(buf, 0, size, 0)
      return detectTxtEncoding(buf)
    } finally {
      await handle.close()
    }
  })

  ipcMain.handle('txt:getInfo', (_event, filePath: string) =>
    getTxtFileInfo(assertBookFileAccess(filePath)),
  )

  ipcMain.handle(
    'txt:readChunk',
    (
      _event,
      filePath: string,
      encoding: string,
      byteOffset: number,
      maxBytes?: number,
    ) =>
      readTxtChunk(
        assertBookFileAccess(filePath),
        encoding,
        byteOffset,
        maxBytes,
      ),
  )

  ipcMain.handle(
    'txt:read',
    async (_event, filePath: string, encoding: string) =>
      readTxtFile(assertBookFileAccess(filePath), encoding),
  )

  ipcMain.handle(
    'txt:getToc',
    (_event, filePath: string, encoding: string) =>
      getTxtFileToc(assertBookFileAccess(filePath), encoding),
  )

  ipcMain.handle(
    'txt:search',
    (
      _event,
      filePath: string,
      encoding: string,
      query: string,
      limit?: number,
    ) =>
      searchTxtFile(
        assertBookFileAccess(filePath),
        encoding,
        query,
        typeof limit === 'number' ? limit : undefined,
      ),
  )

  ipcMain.handle(
    'progress:get',
    (_event, bookId: string) => getProgress(bookId),
  )

  ipcMain.handle(
    'progress:save',
    (
      _event,
      bookId: string,
      position: Record<string, unknown>,
      progressPercent: number,
    ) => saveProgress(bookId, position, progressPercent),
  )

  ipcMain.handle('settings:getAll', () => getAllSettings())

  ipcMain.handle('settings:set', (_event, key: string, value: string) => {
    setSetting(key, value)
    return getAllSettings()
  })

  ipcMain.handle('settings:reset', () => resetSettings())

  ipcMain.handle('stats:addReadingTime', (_event, bookId: string, seconds: number) => {
    addReadingTime(bookId, seconds)
    return { ok: true }
  })

  ipcMain.handle('stats:get', () => getReadingStats())

  ipcMain.handle('search:query', (_event, query: string, limit?: number) =>
    searchLibrary(query, limit),
  )
  ipcMain.handle('search:status', () => getSearchStatus())
  ipcMain.handle('search:ensureIndex', () => indexMissingBooks())

  ipcMain.handle('bookmarks:list', (_event, bookId: string) =>
    listBookmarks(bookId),
  )

  ipcMain.handle(
    'bookmarks:create',
    (
      _event,
      bookId: string,
      label: string,
      position: Record<string, unknown>,
      progressPercent?: number,
    ) =>
      createBookmark({
        book_id: bookId,
        label,
        position,
        progress_percent: progressPercent,
      }),
  )

  ipcMain.handle('bookmarks:remove', (_event, id: string) => {
    removeBookmark(id)
    return true
  })
}
