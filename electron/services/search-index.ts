import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import iconv from 'iconv-lite'
import JSZip from 'jszip'
import { getDatabase } from '../db'
import { detectTxtEncoding } from './txt'
import type { BookFormat } from '../db/books'
import { buildFtsMatch, makeSnippet, tokenizeForIndex } from './search-tokens'

const MAX_TEXT_BYTES = 64 * 1024 * 1024
const CHUNK_CHARS = 1800
const require = createRequire(import.meta.url)

/** PDF 文本提取同样需要 CMap/标准字体，否则 pdf.js 会在 dev 终端刷警告。 */
function getPdfjsAssetUrls(): { cMapUrl: string; standardFontDataUrl: string } {
  const root = path.dirname(require.resolve('pdfjs-dist/package.json'))
  return {
    cMapUrl: `${path.join(root, 'cmaps')}${path.sep}`,
    standardFontDataUrl: `${path.join(root, 'standard_fonts')}${path.sep}`,
  }
}

interface IndexedBookRow {
  id: string
  title: string
  author: string | null
  format: BookFormat
  file_path: string
  file_size: number
}

interface SearchChunk {
  location: string
  label: string
  body: string
}

export interface SearchHit {
  bookId: string
  title: string
  author: string | null
  format: BookFormat
  location: Record<string, unknown>
  label: string
  snippet: string
}

export interface SearchStatus {
  total: number
  indexed: number
  indexing: number
  chunks: number
  rows: number
  errors: string[]
}

const indexingBooks = new Set<string>()
const indexErrors = new Map<string, string>()
let indexRun: Promise<void> | null = null

function splitLongText(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, '\n').trim()
  if (!normalized) return []
  const paragraphs = normalized.split(/\n{2,}/)
  const chunks: string[] = []
  let current = ''
  for (const paragraph of paragraphs) {
    const next = current ? `${current}\n\n${paragraph}` : paragraph
    if (next.length <= CHUNK_CHARS) {
      current = next
      continue
    }
    if (current) chunks.push(current)
    if (paragraph.length <= CHUNK_CHARS) {
      current = paragraph
      continue
    }
    for (let i = 0; i < paragraph.length; i += CHUNK_CHARS) {
      const piece = paragraph.slice(i, i + CHUNK_CHARS)
      if (piece.length === CHUNK_CHARS) chunks.push(piece)
      else current = piece
    }
  }
  if (current) chunks.push(current)
  return chunks
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
}

function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<(br|hr)\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|section|article|li|h[1-6]|tr|blockquote)>/gi, '\n\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function indexTxt(
  filePath: string,
): Promise<SearchChunk[]> {
  const buffer = await fs.readFile(filePath)
  if (buffer.length > MAX_TEXT_BYTES) {
    throw new Error('FILE_TOO_LARGE')
  }
  const encoding = detectTxtEncoding(buffer)
  const text = iconv.decode(buffer, encoding)
  const lines = text.split(/\r?\n/)
  const chunks: SearchChunk[] = []
  let chapter = ''
  let chunkLines: string[] = []
  let chunkChars = 0
  let chunkStartByte = 0
  let chunkStartLine = 1
  let byteCursor = 0

  const flush = (lineNumber: number) => {
    if (chunkLines.length === 0) return
    const body = chunkLines.join('\n').trim()
    if (body) {
      chunks.push({
        location: JSON.stringify({
          format: 'txt',
          firstByte: chunkStartByte,
          scrollTop: 0,
        }),
        label: chapter || `第 ${chunkStartLine} 行`,
        body,
      })
    }
    chunkLines = []
    chunkChars = 0
    chunkStartByte = byteCursor
    chunkStartLine = lineNumber
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (isHeading(line)) {
      if (chunkLines.length > 0) flush(i + 1)
      chapter = line.trim()
    }
    if (chunkChars > 0 && chunkChars + line.length > CHUNK_CHARS) {
      flush(i + 1)
    }
    if (chunkLines.length === 0) {
      chunkStartByte = byteCursor
      chunkStartLine = i + 1
    }
    chunkLines.push(line)
    chunkChars += line.length + 1
    byteCursor += iconv.encode(`${line}\n`, encoding).length
  }
  flush(lines.length + 1)
  return chunks
}

function isHeading(line: string): boolean {
  const value = line.trim()
  return (
    value.length > 0 &&
    value.length <= 64 &&
    /^(第\s*[0-9一二三四五六七八九十百千万零两]+\s*[章节回卷部篇集]|序章|序言|楔子|引子|前言|后记|尾声|终章|番外|chapter\s+[0-9ivxlcdm]+)/i.test(
      value,
    )
  )
}

function normalizeZipPath(base: string, href: string): string {
  const decoded = decodeURIComponent(href)
  return path.posix.normalize(path.posix.join(base, decoded))
}

async function indexEpub(filePath: string): Promise<SearchChunk[]> {
  const zip = await JSZip.loadAsync(await fs.readFile(filePath))
  const container = await zip.file('META-INF/container.xml')?.async('string')
  const opfPath = container?.match(/full-path="([^"]+)"/i)?.[1]
  if (!opfPath) throw new Error('EPUB_OPF_MISSING')
  const opf = await zip.file(opfPath)?.async('string')
  if (!opf) throw new Error('EPUB_OPF_MISSING')
  const base = path.posix.dirname(opfPath)
  const manifest = new Map<string, string>()
  for (const match of opf.matchAll(/<item\b[^>]*>/gi)) {
    const tag = match[0]
    const id = tag.match(/\bid="([^"]+)"/i)?.[1]
    const href = tag.match(/\bhref="([^"]+)"/i)?.[1]
    const mediaType = tag.match(/\bmedia-type="([^"]+)"/i)?.[1]
    if (id && href && mediaType?.includes('xhtml')) {
      manifest.set(id, normalizeZipPath(base, href))
    }
  }
  const spine = [...opf.matchAll(/<itemref\b[^>]*\bidref="([^"]+)"/gi)]
    .map((match) => manifest.get(match[1]!))
    .filter((href): href is string => Boolean(href))

  const chunks: SearchChunk[] = []
  let chapterIndex = 0
  for (const href of spine) {
    const html = await zip.file(href)?.async('string')
    if (!html) continue
    chapterIndex += 1
    const heading = htmlToText(html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i)?.[1] ?? '')
    const text = htmlToText(html)
    if (!text) continue
    const parts = splitLongText(text)
    for (let i = 0; i < parts.length; i++) {
      chunks.push({
        location: JSON.stringify({ format: 'epub', href }),
        label: heading
          ? `${heading}${parts.length > 1 ? ` · ${i + 1}` : ''}`
          : `第 ${chapterIndex} 章${parts.length > 1 ? ` · ${i + 1}` : ''}`,
        body: parts[i]!,
      })
    }
  }
  return chunks
}

async function indexPdf(filePath: string): Promise<SearchChunk[]> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as typeof import('pdfjs-dist')
  const data = new Uint8Array(await fs.readFile(filePath))
  if (data.byteLength > MAX_TEXT_BYTES) {
    throw new Error('FILE_TOO_LARGE')
  }
  const init = {
    data,
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    ...getPdfjsAssetUrls(),
  } as unknown as Parameters<typeof pdfjs.getDocument>[0]
  const task = pdfjs.getDocument(init)
  try {
    const pdf = await task.promise
    const chunks: SearchChunk[] = []
    for (let page = 1; page <= pdf.numPages; page++) {
      const rendered = await pdf.getPage(page)
      const content = await rendered.getTextContent()
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      for (const [index, body] of splitLongText(text).entries()) {
        chunks.push({
          location: JSON.stringify({ format: 'pdf', page, scrollTop: 0 }),
          label: `第 ${page} 页${index > 0 ? ` · ${index + 1}` : ''}`,
          body,
        })
      }
    }
    return chunks
  } finally {
    await task.destroy()
  }
}

async function extractChunks(
  book: IndexedBookRow,
): Promise<SearchChunk[]> {
  if (book.format === 'txt') return indexTxt(book.file_path)
  if (book.format === 'epub') return indexEpub(book.file_path)
  if (book.format === 'pdf') return indexPdf(book.file_path)
  // MOBI/AZW3/FB2/CBZ are readable through foliate, but not text-indexed yet.
  return []
}

function contentHash(book: IndexedBookRow, mtimeMs: number): string {
  return createHash('sha1')
    .update(`${book.id}:${book.file_size}:${mtimeMs}`)
    .digest('hex')
}

function indexedIds(): Map<string, string> {
  const rows = getDatabase()
    .prepare('SELECT book_id, content_hash FROM search_index_meta')
    .all() as { book_id: string; content_hash: string }[]
  return new Map(rows.map((row) => [row.book_id, row.content_hash]))
}

export function getSearchStatus(): SearchStatus {
  const db = getDatabase()
  const total = (
    db.prepare('SELECT COUNT(*) AS count FROM books').get() as { count: number }
  ).count
  const indexed = (
    db
      .prepare(
        'SELECT COUNT(*) AS count FROM search_index_meta WHERE book_id IN (SELECT id FROM books)',
      )
      .get() as { count: number }
  ).count
  const chunks = (
    db
      .prepare('SELECT COALESCE(SUM(chunk_count), 0) AS count FROM search_index_meta')
      .get() as { count: number }
  ).count
  const rows = (
    db.prepare('SELECT COUNT(*) AS count FROM book_search').get() as {
      count: number
    }
  ).count
  return {
    total,
    indexed,
    indexing: indexingBooks.size,
    chunks,
    rows,
    errors: [...indexErrors.entries()].map(([id, message]) => `${id}: ${message}`),
  }
}

export function removeBookFromSearchIndex(bookId: string): void {
  const db = getDatabase()
  db.transaction(() => {
    db.prepare('DELETE FROM book_search WHERE book_id = ?').run(bookId)
    db.prepare('DELETE FROM search_index_meta WHERE book_id = ?').run(bookId)
  })()
}

async function indexOne(book: IndexedBookRow, hash: string): Promise<void> {
  const chunks = await extractChunks(book)
  const db = getDatabase()
  db.transaction(() => {
    db.prepare('DELETE FROM book_search WHERE book_id = ?').run(book.id)
    const insert = db.prepare(
      `INSERT INTO book_search (book_id, location, label, body, tokens)
       VALUES (?, ?, ?, ?, ?)`,
    )
    for (const chunk of chunks) {
      insert.run(
        book.id,
        chunk.location,
        chunk.label,
        chunk.body,
        tokenizeForIndex(chunk.body),
      )
    }
    db.prepare(
      `INSERT INTO search_index_meta (book_id, content_hash, chunk_count, indexed_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(book_id) DO UPDATE SET
         content_hash = excluded.content_hash,
         chunk_count = excluded.chunk_count,
         indexed_at = excluded.indexed_at`,
    ).run(book.id, hash, chunks.length, Date.now())
  })()
}

export function indexMissingBooks(): Promise<void> {
  if (indexRun) return indexRun
  indexRun = (async () => {
    const books = getDatabase()
      .prepare(
        'SELECT id, title, author, format, file_path, file_size FROM books',
      )
      .all() as IndexedBookRow[]
    const existing = indexedIds()
    for (const book of books) {
      let hash: string
      try {
        const stat = await fs.stat(book.file_path)
        hash = contentHash(book, stat.mtimeMs)
      } catch {
        continue
      }
      if (existing.get(book.id) === hash) continue
      indexingBooks.add(book.id)
      indexErrors.delete(book.id)
      try {
        await indexOne(book, hash)
      } catch (err) {
        indexErrors.set(book.id, err instanceof Error ? err.message : String(err))
      } finally {
        indexingBooks.delete(book.id)
      }
    }
  })().finally(() => {
    indexRun = null
  })
  return indexRun
}

export function searchLibrary(query: string, limit = 60): SearchHit[] {
  const match = buildFtsMatch(query)
  if (!match) return []
  const rows = getDatabase()
    .prepare(
      `SELECT book_search.book_id AS book_id,
              book_search.location AS location,
              book_search.label AS label,
              book_search.body AS body,
              b.title AS title,
              b.author AS author,
              b.format AS format,
              bm25(book_search) AS rank
       FROM book_search
       JOIN books b ON b.id = book_search.book_id
       WHERE book_search MATCH ?
       ORDER BY rank
       LIMIT ?`,
    )
    .all(match, Math.min(Math.max(limit, 1), 200)) as {
    book_id: string
    location: string
    label: string
    body: string
    title: string
    author: string | null
    format: BookFormat
  }[]
  return rows.map((row) => {
    let location: Record<string, unknown> = {}
    try {
      location = JSON.parse(row.location) as Record<string, unknown>
    } catch {
      // ignore malformed location
    }
    return {
      bookId: row.book_id,
      title: row.title,
      author: row.author,
      format: row.format,
      location,
      label: row.label,
      snippet: makeSnippet(row.body, query),
    }
  })
}
