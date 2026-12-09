import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { UpdateStatus } from './updater'

const api = {
  platform: process.platform as string,
  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowToggleMaximize: () => ipcRenderer.send('window:toggleMaximize'),
  windowClose: () => ipcRenderer.send('window:close'),
  windowIsMaximized: () =>
    ipcRenderer.invoke('window:isMaximized') as Promise<boolean>,
  onWindowMaximizedChange: (callback: (maximized: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, maximized: boolean) =>
      callback(maximized)
    ipcRenderer.on('app:windowMaximizedChanged', listener)
    return () => {
      ipcRenderer.removeListener('app:windowMaximizedChanged', listener)
    }
  },
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  getDataPath: () => ipcRenderer.invoke('app:getDataPath') as Promise<string>,
  setWindowTitle: (title: string) =>
    ipcRenderer.invoke('app:setWindowTitle', title),
  listBooks: (query?: unknown) =>
    ipcRenderer.invoke('books:list', query) as Promise<unknown[]>,
  listRecentBooks: (limit?: number) =>
    ipcRenderer.invoke('books:listRecent', limit) as Promise<unknown[]>,
  touchLastRead: (bookId: string) =>
    ipcRenderer.invoke('books:touchLastRead', bookId) as Promise<boolean>,
  clearRecentReading: (bookId: string) =>
    ipcRenderer.invoke('books:clearRecentReading', bookId) as Promise<boolean>,
  setBookFavorite: (bookId: string, favorite: boolean) =>
    ipcRenderer.invoke('books:setFavorite', bookId, favorite) as Promise<unknown>,
  getBook: (id: string) => ipcRenderer.invoke('books:get', id),
  removeBook: (id: string) => ipcRenderer.invoke('books:remove', id),
  importDialog: (filterName?: string) =>
    ipcRenderer.invoke('books:importDialog', filterName),
  importPaths: (paths: string[]) =>
    ipcRenderer.invoke('books:importPaths', paths),
  importFolderDialog: (filterName?: string) =>
    ipcRenderer.invoke('books:importFolderDialog', filterName),
  importFolder: (folderPath: string) =>
    ipcRenderer.invoke('books:importFolder', folderPath),
  updateBookMetadata: (
    bookId: string,
    input: { title: string; author: string | null; description: string | null },
  ) => ipcRenderer.invoke('books:updateMetadata', bookId, input),
  listTags: () => ipcRenderer.invoke('books:listTags'),
  getBookReaderSettings: (bookId: string) =>
    ipcRenderer.invoke('books:getReaderSettings', bookId),
  setBookReaderSettings: (bookId: string, settings: Record<string, string>) =>
    ipcRenderer.invoke('books:setReaderSettings', bookId, settings),
  clearBookReaderSettings: (bookId: string) =>
    ipcRenderer.invoke('books:clearReaderSettings', bookId),
  setBookTags: (bookId: string, names: string[]) =>
    ipcRenderer.invoke('books:setTags', bookId, names),
  renameTag: (tagId: string, name: string) =>
    ipcRenderer.invoke('tags:rename', tagId, name),
  deleteTag: (tagId: string) => ipcRenderer.invoke('tags:delete', tagId),
  readFileBase64: (filePath: string) =>
    ipcRenderer.invoke('books:readFile', filePath) as Promise<string>,
  readPdfBuffer: (filePath: string) =>
    ipcRenderer.invoke('pdf:readBuffer', filePath) as Promise<Uint8Array>,
  getProgress: (bookId: string) => ipcRenderer.invoke('progress:get', bookId),
  saveProgress: (
    bookId: string,
    position: Record<string, unknown>,
    progressPercent: number,
  ) => ipcRenderer.invoke('progress:save', bookId, position, progressPercent),
  listBookmarks: (bookId: string) =>
    ipcRenderer.invoke('bookmarks:list', bookId) as Promise<unknown[]>,
  createBookmark: (
    bookId: string,
    label: string,
    position: Record<string, unknown>,
    progressPercent?: number,
  ) => ipcRenderer.invoke('bookmarks:create', bookId, label, position, progressPercent),
  removeBookmark: (id: string) =>
    ipcRenderer.invoke('bookmarks:remove', id) as Promise<boolean>,
  searchLibrary: (query: string, limit?: number) =>
    ipcRenderer.invoke('search:query', query, limit),
  getSearchStatus: () => ipcRenderer.invoke('search:status'),
  ensureSearchIndex: () => ipcRenderer.invoke('search:ensureIndex'),
  addReadingTime: (bookId: string, seconds: number) =>
    ipcRenderer.invoke('stats:addReadingTime', bookId, seconds),
  getReadingStats: () => ipcRenderer.invoke('stats:get'),
  getSettings: () => ipcRenderer.invoke('settings:getAll'),
  setSetting: (key: string, value: string) =>
    ipcRenderer.invoke('settings:set', key, value),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),
  getCover: (bookId: string) =>
    ipcRenderer.invoke('books:getCover', bookId) as Promise<string | null>,
  saveCover: (bookId: string, data: Uint8Array) =>
    ipcRenderer.invoke('books:saveCover', bookId, data) as Promise<boolean>,
  toFileUrl: (filePath: string) =>
    ipcRenderer.invoke('books:toFileUrl', filePath) as Promise<string>,
  detectTxtEncoding: (filePath: string) =>
    ipcRenderer.invoke('txt:detectEncoding', filePath) as Promise<string>,
  getTxtInfo: (filePath: string) =>
    ipcRenderer.invoke('txt:getInfo', filePath) as Promise<{
      totalBytes: number
      chunkBytes: number
    }>,
  readTxtChunk: (
    filePath: string,
    encoding: string,
    byteOffset: number,
    maxBytes?: number,
  ) =>
    ipcRenderer.invoke(
      'txt:readChunk',
      filePath,
      encoding,
      byteOffset,
      maxBytes,
    ) as Promise<{
      text: string
      encoding: string
      byteOffset: number
      byteLength: number
      totalBytes: number
      hasMore: boolean
    }>,
  getTxtToc: (filePath: string, encoding: string) =>
    ipcRenderer.invoke('txt:getToc', filePath, encoding) as Promise<{
      title: string
      byteOffset: number
      line: number
    }[]>,
  readTxt: (filePath: string, encoding: string) =>
    ipcRenderer.invoke('txt:read', filePath, encoding) as Promise<{
      text: string
      encoding: string
      truncated: boolean
    }>,
  searchTxt: (
    filePath: string,
    encoding: string,
    query: string,
    limit?: number,
  ) =>
    ipcRenderer.invoke('txt:search', filePath, encoding, query, limit) as Promise<{
      hits: { byteOffset: number; line: number; excerpt: string }[]
      truncated: boolean
    }>,
  getUpdateStatus: () =>
    ipcRenderer.invoke('updater:getStatus') as Promise<UpdateStatus>,
  checkForUpdates: () =>
    ipcRenderer.invoke('updater:check') as Promise<UpdateStatus>,
  downloadUpdate: () =>
    ipcRenderer.invoke('updater:download') as Promise<UpdateStatus>,
  installUpdate: () =>
    ipcRenderer.invoke('updater:install') as Promise<boolean>,
  onUpdateStatus: (callback: (status: UpdateStatus) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      status: UpdateStatus,
    ) => callback(status)
    ipcRenderer.on('updater:status', listener)
    return () => {
      ipcRenderer.removeListener('updater:status', listener)
    }
  },
  consumeOpenFiles: () => ipcRenderer.invoke('app:consumeOpenFiles') as Promise<string[]>,
  onOpenFiles: (callback: (paths: string[]) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, paths: string[]) =>
      callback(paths)
    ipcRenderer.on('app:openFiles', listener)
    return () => {
      ipcRenderer.removeListener('app:openFiles', listener)
    }
  },
}

contextBridge.exposeInMainWorld('electronAPI', api)

export type ElectronAPI = typeof api
