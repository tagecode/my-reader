import type { ElectronAPI } from '../../electron/preload'
import type {
  ImportBookError,
  ImportErrorCode,
} from '../../electron/services/import'
import type { UpdateStatus } from '../../electron/updater'

export type { ImportBookError, ImportErrorCode, UpdateStatus }

export type {
  LibraryFormatFilter,
  LibrarySortField,
  LibrarySortOrder,
  LibraryStatusFilter,
  ListBooksQuery,
} from './library'

export interface Tag {
  id: string
  name: string
}

export interface TagWithCount extends Tag {
  count: number
}

export interface Book {
  id: string
  title: string
  author: string | null
  description: string | null
  tags: Tag[]
  format: 'epub' | 'txt' | 'pdf' | 'mobi' | 'azw3' | 'fb2' | 'cbz'
  file_path: string
  file_size: number
  cover_path: string | null
  is_favorite: number
  imported_at: number
  updated_at: number
  progress_percent?: number
  last_read_at?: number | null
}

export interface ReadingProgress {
  book_id: string
  position: string
  progress_percent: number
  last_read_at: number | null
  updated_at: number
}

export interface Bookmark {
  id: string
  book_id: string
  label: string
  position: string
  progress_percent: number | null
  created_at: number
  updated_at: number
}

export interface ImportBooksResult {
  imported: string[]
  errors: ImportBookError[]
}

export type MetadataUpdateResult =
  | { ok: true; book: Book }
  | { ok: false; error: 'NOT_FOUND' | 'INVALID' | 'UNKNOWN' }

export type TagUpdateResult =
  | { ok: true; tags: Tag[] }
  | { ok: false; error: 'NOT_FOUND' | 'UNKNOWN' }

export type TagMutationResult =
  | { ok: true; tag: Tag }
  | { ok: false; error: 'NOT_FOUND' | 'DUPLICATE' | 'INVALID' | 'UNKNOWN' }

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}

export {}
