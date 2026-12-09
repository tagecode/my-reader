import path from 'node:path'
import type { BookFormat } from '../../db/books'
import { extractEpubMetadata } from './epub'
import { extractFb2Metadata } from './fb2'

export interface BookMetadata {
  title: string
  author: string | null
  coverBuffer: Buffer | null
  coverExt: string
}

export async function extractMetadata(
  filePath: string,
  format: BookFormat,
): Promise<BookMetadata> {
  const fallbackTitle = path.basename(filePath, path.extname(filePath))

  if (format === 'epub') {
    const epub = await extractEpubMetadata(filePath)
    return {
      title: epub.title,
      author: epub.author,
      coverBuffer: epub.coverBuffer,
      coverExt: epub.coverExt,
    }
  }

  if (format === 'fb2') {
    const fb2 = await extractFb2Metadata(filePath)
    return {
      title: fb2.title ?? fallbackTitle,
      author: fb2.author,
      coverBuffer: null,
      coverExt: 'jpg',
    }
  }

  return {
    title: fallbackTitle,
    author: null,
    coverBuffer: null,
    coverExt: 'jpg',
  }
}
