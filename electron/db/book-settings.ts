import { getBookById } from './books'
import { getDatabase } from './index'

export const READER_SETTING_KEYS = [
  'fontSize',
  'readingWidth',
  'fontFamily',
  'lineHeight',
  'paragraphSpacing',
  'pageMargin',
] as const

export type ReaderSettingKey = (typeof READER_SETTING_KEYS)[number]
export type BookReaderSettings = Partial<Record<ReaderSettingKey, string>>

function isReaderSettingKey(key: string): key is ReaderSettingKey {
  return (READER_SETTING_KEYS as readonly string[]).includes(key)
}

export function getBookReaderSettings(bookId: string): BookReaderSettings | null {
  const db = getDatabase()
  const row = db
    .prepare('SELECT settings_json FROM book_reader_settings WHERE book_id = ?')
    .get(bookId) as { settings_json: string } | undefined
  if (!row) return null
  try {
    const parsed = JSON.parse(row.settings_json) as Record<string, unknown>
    const result: BookReaderSettings = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (isReaderSettingKey(key) && typeof value === 'string') {
        result[key] = value
      }
    }
    return result
  } catch {
    return null
  }
}

export function setBookReaderSettings(
  bookId: string,
  settings: BookReaderSettings,
): BookReaderSettings {
  if (!getBookById(bookId)) throw new Error('BOOK_NOT_FOUND')
  const clean: BookReaderSettings = {}
  for (const key of READER_SETTING_KEYS) {
    const value = settings[key]
    if (typeof value === 'string' && value.length <= 64) clean[key] = value
  }
  const db = getDatabase()
  db.prepare(
    `INSERT INTO book_reader_settings (book_id, settings_json, updated_at)
     VALUES (@book_id, @settings_json, @updated_at)
     ON CONFLICT(book_id) DO UPDATE SET
       settings_json = excluded.settings_json,
       updated_at = excluded.updated_at`,
  ).run({
    book_id: bookId,
    settings_json: JSON.stringify(clean),
    updated_at: Date.now(),
  })
  return clean
}

export function clearBookReaderSettings(bookId: string): void {
  const db = getDatabase()
  db.prepare('DELETE FROM book_reader_settings WHERE book_id = ?').run(bookId)
}
