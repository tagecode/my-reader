import fs from 'node:fs/promises'
import type { Dirent } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { createBook, detectFormat } from '../db/books'
import { saveCover } from './covers'
import { extractMetadata } from './metadata'

/** 可跨进程传输的导入错误码；渲染层负责翻译，主进程不得返回面向用户的文案 */
export type ImportErrorCode =
  | 'UNSUPPORTED_FORMAT'
  | 'NOT_A_FILE'
  | 'NOT_A_DIRECTORY'
  | 'DUPLICATE'
  | 'UNKNOWN'

export interface ImportBookError {
  path: string
  code: ImportErrorCode
}

export interface ImportResult {
  success: boolean
  bookId?: string
  errorCode?: ImportErrorCode
}

export async function importBookFromPath(filePath: string): Promise<ImportResult> {
  try {
    const format = detectFormat(filePath)
    if (!format) {
      return { success: false, errorCode: 'UNSUPPORTED_FORMAT' }
    }

    const stat = await fs.stat(filePath)
    if (!stat.isFile()) {
      return { success: false, errorCode: 'NOT_A_FILE' }
    }

    const meta = await extractMetadata(filePath, format)
    const bookId = randomUUID()
    let coverPath: string | null = null

    if (meta.coverBuffer) {
      coverPath = await saveCover(bookId, meta.coverBuffer, meta.coverExt)
    }

    const book = createBook({
      id: bookId,
      title: meta.title,
      author: meta.author,
      format,
      file_path: filePath,
      file_size: stat.size,
      cover_path: coverPath,
    })

    return { success: true, bookId: book.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const code = (err as NodeJS.ErrnoException | null)?.code
    if (code === 'ENOENT' || code === 'EACCES' || code === 'EISDIR') {
      return { success: false, errorCode: 'NOT_A_FILE' }
    }
    if (message.includes('UNIQUE')) {
      return { success: false, errorCode: 'DUPLICATE' }
    }
    console.error('[import] failed to import', filePath, err)
    return { success: false, errorCode: 'UNKNOWN' }
  }
}

interface FolderScanResult {
  files: string[]
  errors: ImportBookError[]
}

async function scanFolder(
  dir: string,
  depth = 0,
  seen = new Set<string>(),
): Promise<FolderScanResult> {
  const files: string[] = []
  const errors: ImportBookError[] = []
  if (depth > 16) return { files, errors }

  let entries: Dirent[]
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    errors.push({ path: dir, code: 'UNKNOWN' })
    return { files, errors }
  }

  entries.sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    // 跳过隐藏项与符号链接，避免重复导入和目录环
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (seen.has(fullPath)) continue
      seen.add(fullPath)
      const sub = await scanFolder(fullPath, depth + 1, seen)
      files.push(...sub.files)
      errors.push(...sub.errors)
    } else if (entry.isFile() && detectFormat(entry.name)) {
      files.push(fullPath)
    }
  }
  return { files, errors }
}

export async function importFolderFromPath(
  folderPath: string,
): Promise<{ imported: string[]; errors: ImportBookError[] }> {
  try {
    const stat = await fs.stat(folderPath)
    if (!stat.isDirectory()) {
      return { imported: [], errors: [{ path: folderPath, code: 'NOT_A_DIRECTORY' }] }
    }
  } catch {
    return { imported: [], errors: [{ path: folderPath, code: 'NOT_A_DIRECTORY' }] }
  }

  const scan = await scanFolder(folderPath)
  const imported: string[] = []
  for (const filePath of scan.files) {
    const result = await importBookFromPath(filePath)
    if (result.success && result.bookId) {
      imported.push(result.bookId)
    } else {
      scan.errors.push({ path: filePath, code: result.errorCode ?? 'UNKNOWN' })
    }
  }
  return { imported, errors: scan.errors }
}

export async function importBooksFromPaths(
  filePaths: string[],
): Promise<{ imported: string[]; errors: ImportBookError[] }> {
  const imported: string[] = []
  const errors: ImportBookError[] = []

  for (const filePath of filePaths) {
    try {
      const stat = await fs.stat(filePath)
      if (stat.isDirectory()) {
        const result = await importFolderFromPath(filePath)
        imported.push(...result.imported)
        errors.push(...result.errors)
        continue
      }
    } catch (err) {
      errors.push({
        path: filePath,
        code:
          (err as NodeJS.ErrnoException | null)?.code === 'ENOENT'
            ? 'NOT_A_FILE'
            : 'UNKNOWN',
      })
      continue
    }

    const result = await importBookFromPath(filePath)
    if (result.success && result.bookId) {
      imported.push(result.bookId)
    } else {
      errors.push({ path: filePath, code: result.errorCode ?? 'UNKNOWN' })
    }
  }

  return { imported, errors }
}
