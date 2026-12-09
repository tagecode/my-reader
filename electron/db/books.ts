import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { getDatabase } from './index'

export type BookFormat =
  | 'epub'
  | 'txt'
  | 'pdf'
  | 'mobi'
  | 'azw3'
  | 'fb2'
  | 'cbz'

export type LibrarySortField =
  | 'recentRead'
  | 'recentImport'
  | 'title'
  | 'author'
  | 'progress'

export type LibrarySortOrder = 'asc' | 'desc'
export type LibraryFormatFilter = 'all' | BookFormat
export type LibraryStatusFilter =
  | 'all'
  | 'unread'
  | 'reading'
  | 'read'
  | 'favorite'

export interface ListBooksQuery {
  search?: string
  sort?: LibrarySortField
  sortOrder?: LibrarySortOrder
  format?: LibraryFormatFilter
  status?: LibraryStatusFilter
  tag?: string
}

export interface TagRecord {
  id: string
  name: string
}

export interface TagWithCount extends TagRecord {
  count: number
}

export interface BookRecord {
  id: string
  title: string
  author: string | null
  description: string | null
  format: BookFormat
  file_path: string
  file_size: number
  cover_path: string | null
  is_favorite: number
  imported_at: number
  updated_at: number
  progress_percent?: number
  last_read_at?: number | null
  tags: TagRecord[]
}

const SUPPORTED_EXTENSIONS: Record<string, BookFormat> = {
  '.epub': 'epub',
  '.txt': 'txt',
  '.pdf': 'pdf',
  '.mobi': 'mobi',
  '.azw3': 'azw3',
  '.fb2': 'fb2',
  '.cbz': 'cbz',
}

const BOOK_SELECT = `
  SELECT
    b.*,
    COALESCE(r.progress_percent, 0) AS progress_percent,
    r.last_read_at
  FROM books b
  LEFT JOIN reading_progress r ON r.book_id = b.id
`

export function detectFormat(filePath: string): BookFormat | null {
  const ext = path.extname(filePath).toLowerCase()
  return SUPPORTED_EXTENSIONS[ext] ?? null
}

function normalizeQuery(input?: ListBooksQuery | string): ListBooksQuery {
  if (typeof input === 'string') {
    return { search: input }
  }
  return input ?? {}
}

function buildOrderClause(
  sort: LibrarySortField,
  sortOrder: LibrarySortOrder,
): string {
  const dir = sortOrder === 'asc' ? 'ASC' : 'DESC'
  switch (sort) {
    case 'recentRead':
      return `(r.last_read_at IS NULL), r.last_read_at ${dir}, b.imported_at DESC`
    case 'recentImport':
      return `b.imported_at ${dir}`
    case 'title':
      return `b.title COLLATE NOCASE ${dir}`
    case 'author':
      return `COALESCE(b.author, '') COLLATE NOCASE ${dir}`
    case 'progress':
      return `COALESCE(r.progress_percent, 0) ${dir}, b.title COLLATE NOCASE ASC`
    default:
      return `b.imported_at DESC`
  }
}

function defaultSortOrder(
  sort: LibrarySortField,
  sortOrder?: LibrarySortOrder,
): LibrarySortOrder {
  if (sortOrder) return sortOrder
  return sort === 'title' || sort === 'author' ? 'asc' : 'desc'
}

export function listBooks(input?: ListBooksQuery | string): BookRecord[] {
  const query = normalizeQuery(input)
  const db = getDatabase()
  const conditions: string[] = []
  const params: Record<string, unknown> = {}

  if (query.search?.trim()) {
    conditions.push(
      `(b.title LIKE @search OR COALESCE(b.author, '') LIKE @search OR COALESCE(b.description, '') LIKE @search)`,
    )
    params.search = `%${query.search.trim()}%`
  }

  if (query.format && query.format !== 'all') {
    conditions.push('b.format = @format')
    params.format = query.format
  }

  if (query.tag) {
    conditions.push(
      `EXISTS (
        SELECT 1 FROM book_tags bt
        WHERE bt.book_id = b.id AND bt.tag_id = @tag
      )`,
    )
    params.tag = query.tag
  }

  switch (query.status) {
    case 'favorite':
      conditions.push('b.is_favorite = 1')
      break
    case 'unread':
      conditions.push(
        `r.last_read_at IS NULL AND COALESCE(r.progress_percent, 0) < 99.9`,
      )
      break
    case 'reading':
      conditions.push(
        `r.last_read_at IS NOT NULL AND COALESCE(r.progress_percent, 0) > 0 AND COALESCE(r.progress_percent, 0) < 99.9`,
      )
      break
    case 'read':
      conditions.push(`COALESCE(r.progress_percent, 0) >= 99.9`)
      break
    default:
      break
  }

  const sort = query.sort ?? 'recentImport'
  const sortOrder = defaultSortOrder(sort, query.sortOrder)
  const where =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
  const orderBy = buildOrderClause(sort, sortOrder)

  const sql = `${BOOK_SELECT} ${where} ORDER BY ${orderBy}`
  return attachTags(db.prepare(sql).all(params) as BookRecord[])
}

export function listRecentBooks(limit = 8): BookRecord[] {
  const db = getDatabase()
  const safeLimit = Math.min(Math.max(1, limit), 24)
  const rows = db
    .prepare(
      `${BOOK_SELECT}
       WHERE r.last_read_at IS NOT NULL
       ORDER BY r.last_read_at DESC
       LIMIT ?`,
    )
    .all(safeLimit) as BookRecord[]
  return attachTags(rows)
}

export function getBookById(id: string): BookRecord | null {
  const db = getDatabase()
  const row = db
    .prepare(`${BOOK_SELECT} WHERE b.id = ?`)
    .get(id) as BookRecord | undefined
  return row ? (attachTags([row])[0] ?? null) : null
}

export interface CreateBookInput {
  id?: string
  title: string
  author?: string | null
  format: BookFormat
  file_path: string
  file_size: number
  cover_path?: string | null
}

export function createBook(input: CreateBookInput): BookRecord {
  const db = getDatabase()
  const now = Date.now()
  const id = input.id ?? randomUUID()

  db.prepare(
    `INSERT INTO books (id, title, author, format, file_path, file_size, cover_path, is_favorite, imported_at, updated_at)
     VALUES (@id, @title, @author, @format, @file_path, @file_size, @cover_path, 0, @imported_at, @updated_at)`,
  ).run({
    id,
    title: input.title,
    author: input.author ?? null,
    format: input.format,
    file_path: input.file_path,
    file_size: input.file_size,
    cover_path: input.cover_path ?? null,
    imported_at: now,
    updated_at: now,
  })

  db.prepare(
    `INSERT INTO reading_progress (book_id, position, progress_percent, last_read_at, updated_at)
     VALUES (?, '{}', 0, NULL, ?)`,
  ).run(id, now)

  return getBookById(id)!
}

export function removeBook(id: string): void {
  const db = getDatabase()
  db.prepare('DELETE FROM books WHERE id = ?').run(id)
}

export function setBookFavorite(id: string, favorite: boolean): BookRecord | null {
  const db = getDatabase()
  const now = Date.now()
  db.prepare(
    'UPDATE books SET is_favorite = @is_favorite, updated_at = @updated_at WHERE id = @id',
  ).run({ id, is_favorite: favorite ? 1 : 0, updated_at: now })
  return getBookById(id)
}

export function getBookCoverPath(id: string): string | null {
  const book = getBookById(id)
  return book?.cover_path ?? null
}

export function updateBookCoverPath(id: string, coverPath: string): void {
  const db = getDatabase()
  const now = Date.now()
  db.prepare(
    'UPDATE books SET cover_path = @cover_path, updated_at = @updated_at WHERE id = @id',
  ).run({ id, cover_path: coverPath, updated_at: now })
}

function attachTags(rows: BookRecord[]): BookRecord[] {
  if (rows.length === 0) return rows
  const db = getDatabase()
  const byBook = new Map<string, TagRecord[]>()
  // SQLite 默认变量上限为 999，按批查询避免书库很大时占位符超限
  for (let offset = 0; offset < rows.length; offset += 400) {
    const chunk = rows.slice(offset, offset + 400)
    const placeholders = chunk.map(() => '?').join(', ')
    const tagRows = db
      .prepare(
        `SELECT bt.book_id, t.id, t.name
         FROM book_tags bt
         JOIN tags t ON t.id = bt.tag_id
         WHERE bt.book_id IN (${placeholders})
         ORDER BY t.name COLLATE NOCASE`,
      )
      .all(...chunk.map((row) => row.id)) as Array<
      TagRecord & { book_id: string }
    >
    for (const tag of tagRows) {
      const list = byBook.get(tag.book_id) ?? []
      list.push({ id: tag.id, name: tag.name })
      byBook.set(tag.book_id, list)
    }
  }
  return rows.map((row) => ({ ...row, tags: byBook.get(row.id) ?? [] }))
}

const MAX_TAGS_PER_BOOK = 20
const MAX_TAG_LENGTH = 32
const MAX_TITLE_LENGTH = 200
const MAX_AUTHOR_LENGTH = 120
const MAX_DESCRIPTION_LENGTH = 2000

export function normalizeTagNames(names: string[]): string[] {
  const result: string[] = []
  const seen = new Set<string>()
  for (const raw of names) {
    const name = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_LENGTH)
    if (!name) continue
    const key = name.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(name)
    if (result.length >= MAX_TAGS_PER_BOOK) break
  }
  return result
}

export function listTags(): TagWithCount[] {
  const db = getDatabase()
  return db
    .prepare(
      `SELECT t.id, t.name, COUNT(bt.book_id) AS count
       FROM tags t
       LEFT JOIN book_tags bt ON bt.tag_id = t.id
       GROUP BY t.id
       HAVING COUNT(bt.book_id) > 0
       ORDER BY t.name COLLATE NOCASE ASC`,
    )
    .all() as TagWithCount[]
}

export function setBookTags(bookId: string, names: string[]): TagRecord[] {
  const db = getDatabase()
  if (!getBookById(bookId)) throw new Error('BOOK_NOT_FOUND')
  const normalized = normalizeTagNames(names)
  const insertTag = db.prepare(
    `INSERT INTO tags (id, name, created_at) VALUES (?, ?, ?)`,
  )
  const selectTag = db.prepare(
    `SELECT id, name FROM tags WHERE name = ? COLLATE NOCASE`,
  )
  const insertLink = db.prepare(
    `INSERT OR IGNORE INTO book_tags (book_id, tag_id) VALUES (?, ?)`,
  )

  const apply = db.transaction(() => {
    db.prepare('DELETE FROM book_tags WHERE book_id = ?').run(bookId)
    for (const name of normalized) {
      let tag = selectTag.get(name) as TagRecord | undefined
      if (!tag) {
        const id = randomUUID()
        insertTag.run(id, name, Date.now())
        tag = { id, name }
      }
      insertLink.run(bookId, tag.id)
    }
  })
  apply()

  return (getBookById(bookId)?.tags ?? []).slice()
}

export interface BookMetadataInput {
  title: string
  author: string | null
  description: string | null
}

export function updateBookMetadata(
  id: string,
  input: BookMetadataInput,
): BookRecord | null {
  const db = getDatabase()
  const title = input.title.trim().slice(0, MAX_TITLE_LENGTH)
  if (!title) throw new Error('INVALID_TITLE')
  const author = input.author?.trim().slice(0, MAX_AUTHOR_LENGTH) || null
  const description =
    input.description?.trim().slice(0, MAX_DESCRIPTION_LENGTH) || null

  db.prepare(
    `UPDATE books
     SET title = @title, author = @author, description = @description,
         updated_at = @updated_at
     WHERE id = @id`,
  ).run({
    id,
    title,
    author,
    description,
    updated_at: Date.now(),
  })
  return getBookById(id)
}

export function renameTag(id: string, name: string): TagRecord | null {
  const db = getDatabase()
  const trimmed = name.replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_LENGTH)
  if (!trimmed) throw new Error('INVALID_TAG')
  db.prepare('UPDATE tags SET name = ? WHERE id = ?').run(trimmed, id)
  const row = db
    .prepare('SELECT id, name FROM tags WHERE id = ?')
    .get(id) as TagRecord | undefined
  return row ?? null
}

export function deleteTag(id: string): boolean {
  const db = getDatabase()
  const result = db.prepare('DELETE FROM tags WHERE id = ?').run(id)
  return result.changes > 0
}
