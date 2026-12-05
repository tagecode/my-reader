import fs from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createBook, detectFormat } from '../db/books'
import { saveCover } from './covers'
import { extractMetadata } from './metadata'

/** 可跨进程传输的导入错误码；渲染层负责翻译，主进程不得返回面向用户的文案 */
export type ImportErrorCode =
  | 'UNSUPPORTED_FORMAT'
  | 'NOT_A_FILE'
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

export async function importBooksFromPaths(
  filePaths: string[],
): Promise<{ imported: string[]; errors: ImportBookError[] }> {
  const imported: string[] = []
  const errors: ImportBookError[] = []

  for (const filePath of filePaths) {
    const result = await importBookFromPath(filePath)
    if (result.success && result.bookId) {
      imported.push(result.bookId)
    } else {
      errors.push({ path: filePath, code: result.errorCode ?? 'UNKNOWN' })
    }
  }

  return { imported, errors }
}
