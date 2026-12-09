import fs from 'node:fs/promises'
import iconv from 'iconv-lite'
import jschardet from 'jschardet'

export const TXT_ENCODINGS = [
  'UTF-8',
  'GBK',
  'GB18030',
  'Big5',
] as const

export type TxtEncoding = (typeof TXT_ENCODINGS)[number]

/** 单次分块读取的默认字节数（512KB） */
export const TXT_CHUNK_BYTES = 512 * 1024

/** 小于等于此大小的文件可一次性读入内存 */
export const TXT_SMALL_FILE_BYTES = TXT_CHUNK_BYTES

export interface TxtFileInfo {
  totalBytes: number
  chunkBytes: number
}

export interface TxtChunkResult {
  text: string
  encoding: string
  byteOffset: number
  byteLength: number
  totalBytes: number
  hasMore: boolean
}

function normalizeEncoding(name: string): TxtEncoding {
  const upper = name.toUpperCase().replace(/[_-]/g, '')
  if (upper.includes('UTF8') || upper === 'ASCII') return 'UTF-8'
  if (upper.includes('GB18030')) return 'GB18030'
  if (upper.includes('GBK') || upper.includes('GB2312')) return 'GBK'
  if (upper.includes('BIG5') || upper.includes('BIG5HKSCS')) return 'Big5'
  return 'UTF-8'
}

export function detectTxtEncoding(buffer: Buffer): TxtEncoding {
  const sample = buffer.subarray(0, Math.min(buffer.length, 64 * 1024))
  const detected = jschardet.detect(sample)
  if (detected?.encoding) {
    return normalizeEncoding(detected.encoding)
  }
  return 'UTF-8'
}

/** 在非文件末尾时，将分块边界对齐到换行或完整字符，避免截断多字节字符。 */
function alignChunkEnd(
  buffer: Buffer,
  encoding: string,
  atEof: boolean,
): Buffer {
  if (atEof || buffer.length === 0) return buffer

  const tailSearchStart = Math.max(0, buffer.length - 4096)
  const lastNewline = buffer.lastIndexOf(0x0a)
  if (lastNewline >= tailSearchStart) {
    return buffer.subarray(0, lastNewline + 1)
  }

  const enc = encoding.toUpperCase()
  if (enc.includes('UTF-8') || enc === 'UTF-8') {
    let end = buffer.length
    while (end > 0 && (buffer[end - 1]! & 0xc0) === 0x80) end--
    if (end > 0) {
      const lead = buffer[end - 1]!
      const seqLen =
        lead >= 0xf0 ? 4 : lead >= 0xe0 ? 3 : lead >= 0xc0 ? 2 : 1
      if (buffer.length - (end - 1) < seqLen) end--
    }
    return buffer.subarray(0, Math.max(0, end))
  }

  if (enc === 'GBK' || enc === 'BIG5' || enc.includes('18030')) {
    const evenLen = buffer.length % 2 === 0 ? buffer.length : buffer.length - 1
    return buffer.subarray(0, evenLen)
  }

  return buffer
}

export async function getTxtFileInfo(filePath: string): Promise<TxtFileInfo> {
  const stat = await fs.stat(filePath)
  return { totalBytes: stat.size, chunkBytes: TXT_CHUNK_BYTES }
}

export async function readTxtChunk(
  filePath: string,
  encoding: string,
  byteOffset: number,
  maxBytes = TXT_CHUNK_BYTES,
): Promise<TxtChunkResult> {
  const stat = await fs.stat(filePath)
  const totalBytes = stat.size
  const safeOffset = Math.max(0, Math.min(byteOffset, totalBytes))

  if (safeOffset >= totalBytes) {
    return {
      text: '',
      encoding,
      byteOffset: safeOffset,
      byteLength: 0,
      totalBytes,
      hasMore: false,
    }
  }

  const toRead = Math.min(maxBytes, totalBytes - safeOffset)
  const atEof = safeOffset + toRead >= totalBytes

  const handle = await fs.open(filePath, 'r')
  try {
    const buf = Buffer.alloc(toRead)
    const { bytesRead } = await handle.read(buf, 0, toRead, safeOffset)
    let slice: Buffer = buf.subarray(0, bytesRead)
    slice = Buffer.from(alignChunkEnd(slice, encoding, atEof))
    const text = iconv.decode(slice, encoding)
    const byteLength = slice.length

    return {
      text,
      encoding,
      byteOffset: safeOffset,
      byteLength,
      totalBytes,
      hasMore: safeOffset + byteLength < totalBytes,
    }
  } finally {
    await handle.close()
  }
}

export async function readTxtFile(
  filePath: string,
  encoding: string,
): Promise<{ text: string; encoding: string; truncated: boolean }> {
  const stat = await fs.stat(filePath)
  const buf = await fs.readFile(filePath)
  const text = iconv.decode(buf, encoding)
  return {
    text,
    encoding,
    truncated: stat.size > TXT_SMALL_FILE_BYTES,
  }
}

export interface TxtChapter {
  title: string
  byteOffset: number
  line: number
}

const TXT_TOC_FULL_SCAN_BYTES = 16 * 1024 * 1024
const TXT_TOC_LIMIT = 2000
const TXT_CHAPTER_TITLE_MAX = 64

/** 判断一行是否是章节标题。刻意保守：只认常见标题格式，避免把正文首行误判。 */
export function isTxtChapterTitle(raw: string): boolean {
  const title = raw.replace(/\r$/, '').trim()
  if (!title || title.length > TXT_CHAPTER_TITLE_MAX) return false
  if (/[。！？!?；;，,]$/.test(title)) return false

  if (
    /^第\s*[0-9０-９〇零一二三四五六七八九十百千万两]+\s*[章节回卷部篇集]\s*[：:、.．\-—]?\s*\S/.test(
      title,
    )
  ) {
    // 必须有分隔符或标题内容，避免命中“第一章讲述了……”这类正文句子
    return /[：:、.．\-—\s]/.test(
      title.slice(title.search(/[章节回卷部篇集]/) + 1),
    ) || /^第\s*[0-9０-９〇零一二三四五六七八九十百千万两]+\s*[章节回卷部篇集]$/.test(title)
  }
  if (/^第\s*[0-9０-９〇零一二三四五六七八九十百千万两]+\s*[章节回卷部篇集]$/.test(title)) {
    return true
  }
  if (
    /^(序章|序言|楔子|引子|前言|后记|尾声|终章|番外)(?:\s*[：:、.．\-—]\s*|\s+)?\S{0,48}$/.test(
      title,
    )
  ) {
    return true
  }
  if (
    /^(chapter|part|book)\s+[0-9ivxlcdm]+(?:\s*[：:、.．\-—]\s*|\s+)?.{0,60}$/i.test(
      title,
    )
  ) {
    return true
  }
  return false
}

function chapterByteLength(text: string, encoding: string): number {
  try {
    return iconv.encode(text, encoding as TxtEncoding).length
  } catch {
    return Buffer.byteLength(text, 'utf8')
  }
}

function collectChapters(
  text: string,
  encoding: string,
  absoluteStart: number,
  lineBase: number,
  chapters: TxtChapter[],
): { bytes: number; lines: number } {
  const lines = text.split('\n')
  let bytes = 0
  let line = lineBase

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i]!
    if (isTxtChapterTitle(raw) && chapters.length < TXT_TOC_LIMIT) {
      chapters.push({
        title: raw.replace(/\r$/, '').trim(),
        byteOffset: absoluteStart + bytes,
        line,
      })
    }
    bytes += chapterByteLength(i === lines.length - 1 ? raw : `${raw}\n`, encoding)
    if (i < lines.length - 1) line += 1
  }

  return { bytes, lines: lines.length }
}

/**
 * 扫描 TXT 的章节标题。小文件一次性扫描；大文件按对齐块扫描。
 * 返回的 byteOffset 是行首字节，可直接交给 readTxtChunk。
 */
export async function getTxtFileToc(
  filePath: string,
  encoding: string,
  limit = TXT_TOC_LIMIT,
): Promise<TxtChapter[]> {
  const maxChapters = Math.max(1, Math.min(limit, TXT_TOC_LIMIT))
  const stat = await fs.stat(filePath)
  const chapters: TxtChapter[] = []

  if (stat.size <= TXT_TOC_FULL_SCAN_BYTES) {
    const buffer = await fs.readFile(filePath)
    const text = iconv.decode(buffer, encoding as TxtEncoding)
    collectChapters(text, encoding, 0, 1, chapters)
    return chapters.slice(0, maxChapters)
  }

  let offset = 0
  let lineBase = 1
  while (offset < stat.size && chapters.length < maxChapters) {
    const chunk = await readTxtChunk(filePath, encoding, offset, TXT_CHUNK_BYTES)
    if (!chunk.text) break
    const scan = collectChapters(
      chunk.text,
      encoding,
      chunk.byteOffset,
      lineBase,
      chapters,
    )
    lineBase += scan.lines > 1 ? chunk.text.split('\n').length - 1 : 0
    offset = chunk.byteOffset + chunk.byteLength
    if (!chunk.hasMore) break
  }

  return chapters.slice(0, maxChapters)
}

export interface TxtSearchHit {
  byteOffset: number
  line: number
  excerpt: string
}

export interface TxtSearchResult {
  hits: TxtSearchHit[]
  truncated: boolean
}

/** 完整扫描的上限，超过后仍分块扫描（避免一次性占用过多内存） */
const TXT_SEARCH_FULL_SCAN_BYTES = 16 * 1024 * 1024
const TXT_SEARCH_LIMIT = 200

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function excerptAt(text: string, index: number, length: number): string {
  const before = text.slice(Math.max(0, index - 56), index)
  const after = text.slice(index + length, index + length + 120)
  const collapsed = `${before}${text.slice(index, index + length)}${after}`
    .replace(/\s+/g, ' ')
    .trim()
  return `${index > 56 ? '…' : ''}${collapsed}${
    index + length + 120 < text.length ? '…' : ''
  }`
}

function countNewlines(text: string, from: number, to: number): number {
  let count = 0
  for (let i = from; i < to; i += 1) {
    if (text.charCodeAt(i) === 10) count += 1
  }
  return count
}

function collectHits(
  text: string,
  query: string,
  encoding: string,
  absoluteStart: number,
  lineBase: number,
  hits: TxtSearchHit[],
  limit: number,
): boolean {
  const matcher = new RegExp(escapeRegExp(query), 'gi')
  let line = lineBase
  let cursor = 0
  let match: RegExpExecArray | null

  while ((match = matcher.exec(text)) !== null) {
    if (match[0].length === 0) {
      matcher.lastIndex += 1
      continue
    }
    line += countNewlines(text, cursor, match.index)
    cursor = match.index

    const byteOffset =
      absoluteStart +
      iconv.encode(text.slice(0, match.index), encoding as TxtEncoding).length

    if (hits.length === 0 || hits[hits.length - 1]!.byteOffset !== byteOffset) {
      hits.push({
        byteOffset,
        line,
        excerpt: excerptAt(text, match.index, match[0].length),
      })
      if (hits.length >= limit) return true
    }
  }
  return false
}

/**
 * 在 TXT 中搜索。小文件一次读入；大文件按对齐块扫描。
 * 命中按字节位置排序，可直接用于定位。
 */
export async function searchTxtFile(
  filePath: string,
  encoding: string,
  query: string,
  limit = TXT_SEARCH_LIMIT,
): Promise<TxtSearchResult> {
  const normalized = query.trim()
  if (!normalized) return { hits: [], truncated: false }

  const safeLimit = Math.max(1, Math.min(limit, TXT_SEARCH_LIMIT))
  const stat = await fs.stat(filePath)
  const hits: TxtSearchHit[] = []

  if (stat.size <= TXT_SEARCH_FULL_SCAN_BYTES) {
    const buffer = await fs.readFile(filePath)
    const text = iconv.decode(buffer, encoding as TxtEncoding)
    const truncated = collectHits(text, normalized, encoding, 0, 1, hits, safeLimit)
    return { hits, truncated }
  }

  let offset = 0
  let lineBase = 1
  while (offset < stat.size) {
    const chunk = await readTxtChunk(
      filePath,
      encoding,
      offset,
      TXT_CHUNK_BYTES,
    )
    if (!chunk.text) break

    const truncated = collectHits(
      chunk.text,
      normalized,
      encoding,
      chunk.byteOffset,
      lineBase,
      hits,
      safeLimit,
    )
    if (truncated) return { hits, truncated: true }

    lineBase += countNewlines(chunk.text, 0, chunk.text.length)
    offset = chunk.byteOffset + chunk.byteLength
    if (!chunk.hasMore) break
  }

  return { hits, truncated: false }
}
