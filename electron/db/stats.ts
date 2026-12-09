import { getDatabase } from './index'

export interface ReadingStats {
  totalSeconds: number
  todaySeconds: number
  activeDays: number
  finishedBooks: number
}

function localDay(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addReadingTime(bookId: string, seconds: number): void {
  const amount = Math.max(0, Math.min(600, Math.floor(seconds)))
  if (!bookId || amount === 0) return
  const day = localDay()
  getDatabase()
    .prepare(
      `INSERT INTO reading_time (day, book_id, seconds)
       VALUES (?, ?, ?)
       ON CONFLICT(day, book_id) DO UPDATE SET seconds = seconds + excluded.seconds`,
    )
    .run(day, bookId, amount)
}

export function getReadingStats(): ReadingStats {
  const db = getDatabase()
  const today = localDay()
  const totals = db
    .prepare(
      `SELECT
         COALESCE(SUM(seconds), 0) AS total,
         COALESCE(SUM(CASE WHEN day = ? THEN seconds ELSE 0 END), 0) AS today,
         COUNT(DISTINCT day) AS days
       FROM reading_time`,
    )
    .get(today) as { total: number; today: number; days: number }
  const finished = db
    .prepare(
      `SELECT COUNT(*) AS count FROM reading_progress WHERE progress_percent >= 99`,
    )
    .get() as { count: number }
  return {
    totalSeconds: totals.total,
    todaySeconds: totals.today,
    activeDays: totals.days,
    finishedBooks: finished.count,
  }
}
