import { Clock3Icon, SparklesIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BookCard } from '@/components/library/BookCard'
import { cn } from '@/lib/utils'
import type { LibraryView } from '@/stores/app-store'
import type { Book } from '@/types/electron'

interface RecentReadingSectionProps {
  books: Book[]
  view: LibraryView
  onOpen: (book: Book) => void
  onToggleFavorite: (book: Book) => void
  onClearRecent: (book: Book) => void
}

export function RecentReadingSection({
  books,
  view,
  onOpen,
  onToggleFavorite,
  onClearRecent,
}: RecentReadingSectionProps) {
  const { t } = useTranslation()

  if (books.length === 0) return null

  return (
    <section
      data-testid="recent-section"
      aria-labelledby="library-recent-heading"
      className="relative overflow-hidden rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/[0.07] via-card/70 to-card/40 p-4 shadow-xs"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-primary/[0.055] blur-2xl"
      />
      <header className="relative mb-4 flex items-start gap-3">
        <div
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary ring-1 ring-primary/10"
          aria-hidden
        >
          <Clock3Icon className="size-4" strokeWidth={1.8} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2
              id="library-recent-heading"
              className="flex items-center gap-1.5 font-serif text-[17px] font-semibold"
            >
              {t('library.recentTitle')}
              <SparklesIcon
                className="size-3.5 text-primary/70"
                strokeWidth={1.7}
              />
            </h2>
            <span className="rounded-full border border-primary/15 bg-primary/8 px-2 py-0.5 text-[10px] text-primary">
              {t('library.recentCount', { count: books.length })}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {t('library.recentDescription')}
          </p>
        </div>
      </header>

      <div
        className={cn(
          'relative',
          view === 'grid'
            ? 'grid auto-rows-min grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4'
            : 'flex flex-col gap-2.5',
        )}
      >
        {books.map((book) => (
          <BookCard
            key={book.id}
            book={book}
            view={view}
            section="recent"
            onOpen={onOpen}
            onToggleFavorite={onToggleFavorite}
            onClearRecent={onClearRecent}
          />
        ))}
      </div>
    </section>
  )
}
