import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import type { Book } from '@/types/electron'

interface BookCoverProps {
  book: Book
  className?: string
}

export function BookCover({ book, className }: BookCoverProps) {
  const [src, setSrc] = useState<string | null>(null)
  const [loadedBookId, setLoadedBookId] = useState<string | null>(null)

  useEffect(() => {
    if (!book.cover_path || !window.electronAPI) return
    let cancelled = false
    void window.electronAPI.getCover(book.id).then((data) => {
      if (!cancelled) {
        setLoadedBookId(book.id)
        setSrc(data)
      }
    })
    return () => {
      cancelled = true
    }
  }, [book.id, book.cover_path])

  const displaySrc =
    book.cover_path && loadedBookId === book.id ? src : null

  if (displaySrc) {
    return (
      <img
        src={displaySrc}
        alt={book.title}
        className={className ?? 'size-full object-cover'}
      />
    )
  }

  return (
    <div
      className={cn(
        'flex size-full items-center justify-center bg-gradient-to-br from-muted via-muted to-primary/5 text-muted-foreground',
        className,
      )}
    >
      <span aria-hidden className="font-serif text-xl leading-none opacity-35">
        {book.title.trim().charAt(0).toUpperCase() || book.format.toUpperCase()}
      </span>
    </div>
  )
}
