import fs from 'node:fs'
import path from 'node:path'
import { getDatabase } from '../db/index'

/**
 * 「受控文件访问」：渲染进程只能读取已进入书库（books 表）的文件。
 * 主进程不接受任意路径，避免被用作读取本机任意文件的通道。
 */
export class BookAccessDeniedError extends Error {
  readonly code = 'BOOK_ACCESS_DENIED'

  constructor(filePath: string) {
    super(`BOOK_ACCESS_DENIED: ${filePath}`)
    this.name = 'BookAccessDeniedError'
  }
}

function resolveWithRealPath(filePath: string): string[] {
  const resolved = path.resolve(filePath)
  const variants = new Set<string>([resolved])
  try {
    variants.add(fs.realpathSync.native(resolved))
  } catch {
    // 文件不存在时只比较规范化路径，由调用方负责后续读取报错
  }
  return [...variants]
}

export function isBookFileAllowed(filePath: unknown): boolean {
  if (typeof filePath !== 'string' || filePath.length === 0) return false

  const [resolved, realPath] = resolveWithRealPath(filePath)
  const db = getDatabase()

  if (realPath) {
    const hit = db
      .prepare('SELECT 1 AS ok FROM books WHERE file_path = ? OR file_path = ? LIMIT 1')
      .get(resolved, realPath)
    if (hit) return true
  } else {
    const hit = db
      .prepare('SELECT 1 AS ok FROM books WHERE file_path = ? LIMIT 1')
      .get(resolved)
    if (hit) return true
  }

  // 兜底：早期记录可能是相对路径或大小写不一致，按规范化结果比较
  const rows = db.prepare('SELECT file_path FROM books').all() as {
    file_path: string
  }[]
  return rows.some((row) => {
    const candidate = path.resolve(row.file_path)
    return candidate === resolved || candidate === realPath
  })
}

/** 返回规范化后的路径，供读取逻辑使用；不在书库中则抛错。 */
export function assertBookFileAccess(filePath: unknown): string {
  const resolved = typeof filePath === 'string' ? path.resolve(filePath) : ''
  if (!isBookFileAllowed(filePath)) {
    throw new BookAccessDeniedError(resolved)
  }
  return resolved
}
