import type Database from 'better-sqlite3'

function columnExists(
  db: Database.Database,
  table: string,
  column: string,
): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as {
    name: string
  }[]
  return rows.some((row) => row.name === column)
}

function migrateToV2(db: Database.Database): void {
  if (!columnExists(db, 'reading_progress', 'last_read_at')) {
    db.exec(`ALTER TABLE reading_progress ADD COLUMN last_read_at INTEGER`)
  }
  if (!columnExists(db, 'books', 'is_favorite')) {
    db.exec(
      `ALTER TABLE books ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0`,
    )
  }
  db.exec(
    `CREATE INDEX IF NOT EXISTS idx_reading_progress_last_read ON reading_progress(last_read_at)`,
  )
  db.prepare(
    `UPDATE reading_progress
     SET last_read_at = updated_at
     WHERE last_read_at IS NULL
       AND (progress_percent > 0 OR position != '{}')`,
  ).run()
}

function migrateToV3(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY NOT NULL,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      position TEXT NOT NULL DEFAULT '{}',
      progress_percent REAL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`)
  db.exec(
    `CREATE INDEX IF NOT EXISTS idx_bookmarks_book_created ON bookmarks(book_id, created_at DESC)`,
  )
}

function migrateToV4(db: Database.Database): void {
  if (!columnExists(db, 'books', 'description')) {
    db.exec(`ALTER TABLE books ADD COLUMN description TEXT`)
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      created_at INTEGER NOT NULL
    )`)
  db.exec(`
    CREATE TABLE IF NOT EXISTS book_tags (
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (book_id, tag_id)
    )`)
  db.exec(
    `CREATE INDEX IF NOT EXISTS idx_book_tags_tag ON book_tags(tag_id)`,
  )
}

function migrateToV5(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS book_reader_settings (
      book_id TEXT PRIMARY KEY NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      settings_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )`)
}

function migrateToV6(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS search_index_meta (
      book_id TEXT PRIMARY KEY NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      content_hash TEXT NOT NULL,
      chunk_count INTEGER NOT NULL,
      indexed_at INTEGER NOT NULL
    )`)
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS book_search USING fts5(
      book_id UNINDEXED,
      location UNINDEXED,
      label UNINDEXED,
      body UNINDEXED,
      tokens,
      tokenize = 'unicode61 remove_diacritics 2'
    )`)
}

function migrateToV7(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS reading_time (
      day TEXT NOT NULL,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      seconds INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, book_id)
    )`)
}


function migrateToV8(db: Database.Database): void {
  // SQLite cannot alter a CHECK constraint in place: rebuild books while FKs are off.
  db.pragma('foreign_keys = OFF')
  try {
    db.exec(`
      CREATE TABLE books_v8 (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        author TEXT,
        description TEXT,
        format TEXT NOT NULL CHECK (format IN ('epub', 'txt', 'pdf', 'mobi', 'azw3', 'fb2', 'cbz')),
        file_path TEXT NOT NULL UNIQUE,
        file_size INTEGER NOT NULL DEFAULT 0,
        cover_path TEXT,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        imported_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      INSERT INTO books_v8 SELECT
        id, title, author, description, format, file_path, file_size,
        cover_path, is_favorite, imported_at, updated_at
      FROM books;
      DROP TABLE books;
      ALTER TABLE books_v8 RENAME TO books;
      CREATE INDEX IF NOT EXISTS idx_books_title ON books(title);
      CREATE INDEX IF NOT EXISTS idx_books_author ON books(author);
    `)
  } finally {
    db.pragma('foreign_keys = ON')
  }
}

const STEPS: Record<number, (db: Database.Database) => void> = {
  2: migrateToV2,
  3: migrateToV3,
  4: migrateToV4,
  5: migrateToV5,
  6: migrateToV6,
  7: migrateToV7,
  8: migrateToV8,
}

export function applyPendingMigrations(
  db: Database.Database,
  targetVersion: number,
): void {
  const row = db
    .prepare('SELECT version FROM schema_version LIMIT 1')
    .get() as { version: number } | undefined

  let current = row?.version ?? 0
  if (!row) {
    db.prepare('INSERT INTO schema_version (version) VALUES (0)').run()
    current = 0
  }

  while (current < targetVersion) {
    const next = current + 1
    const step = STEPS[next]
    if (step) step(db)
    db.prepare('UPDATE schema_version SET version = ?').run(next)
    current = next
  }
}
