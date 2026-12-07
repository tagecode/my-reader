import {
  Clock3Icon,
  HardDriveIcon,
  LibraryIcon,
  SettingsIcon,
  ShieldCheckIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BookCover } from '@/components/library/BookCover'
import { cn, formatPercent } from '@/lib/utils'
import { useAppStore, type AppPage } from '@/stores/app-store'
import type { Book } from '@/types/electron'

const navItems: { id: AppPage; labelKey: string; icon: typeof LibraryIcon }[] = [
  { id: 'library', labelKey: 'nav.library', icon: LibraryIcon },
  { id: 'settings', labelKey: 'nav.settings', icon: SettingsIcon },
]

function RecentBook({ book, onOpen }: { book: Book; onOpen: () => void }) {
  const { t } = useTranslation()
  const progress = Math.round(book.progress_percent ?? 0)

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left outline-none transition-colors hover:bg-accent/70 focus-visible:bg-accent/70"
      title={book.title}
    >
      <span className="relative h-11 w-8 shrink-0 overflow-hidden rounded-[5px] border border-border/70 bg-muted shadow-xs">
        <BookCover book={book} className="size-full object-cover" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-[12px] leading-tight font-medium">
          {book.title}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/10">
            <span
              className="block h-full rounded-full bg-primary/80 transition-[width]"
              style={{ width: `${Math.min(100, progress)}%` }}
            />
          </span>
          <span className="text-[10px] text-muted-foreground tabular-nums">
            {formatPercent(progress)}
          </span>
        </span>
      </span>
      <span className="sr-only">{t('common.read')}</span>
    </button>
  )
}

export function Sidebar() {
  const { t } = useTranslation()
  const page = useAppStore((s) => s.page)
  const recentBooks = useAppStore((s) => s.recentBooks)
  const setPage = useAppStore((s) => s.setPage)
  const setCurrentBookId = useAppStore((s) => s.setCurrentBookId)

  const openBook = (book: Book) => {
    setCurrentBookId(book.id)
    setPage('reader')
  }

  return (
    <aside className="flex w-[220px] shrink-0 flex-col border-r border-border/60 bg-sidebar/70">
      <nav className="flex flex-col gap-1 p-3">
        <p className="px-2.5 pb-1.5 text-[10px] font-medium tracking-[0.18em] text-muted-foreground/80 uppercase">
          {t('sidebar.browse')}
        </p>
        {navItems.map(({ id, labelKey, icon: Icon }) => {
          const active = page === id
          return (
            <button
              key={id}
              type="button"
              data-testid={`nav-${id}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => setPage(id)}
              className={cn(
                'group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'bg-primary-soft text-primary shadow-xs'
                  : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground',
              )}
            >
              <span
                className={cn(
                  'grid size-7 place-items-center rounded-lg border transition-colors',
                  active
                    ? 'border-primary/15 bg-primary/10 text-primary'
                    : 'border-transparent bg-muted/70 text-muted-foreground group-hover:text-foreground',
                )}
              >
                <Icon className="size-4" strokeWidth={1.8} />
              </span>
              {t(labelKey)}
              {active && (
                <span className="ml-auto size-1.5 rounded-full bg-primary" />
              )}
            </button>
          )
        })}
      </nav>

      {recentBooks.length > 0 && (
        <>
          <div className="mx-4 h-px bg-border/60" />
          <section className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 py-3">
            <div className="flex items-center justify-between px-2.5 pb-1.5">
              <p className="text-[10px] font-medium tracking-[0.18em] text-muted-foreground/80 uppercase">
                {t('sidebar.recent')}
              </p>
              <Clock3Icon
                className="size-3 text-muted-foreground/60"
                strokeWidth={1.8}
              />
            </div>
            <div className="flex flex-col gap-0.5">
              {recentBooks.slice(0, 4).map((book) => (
                <RecentBook
                  key={book.id}
                  book={book}
                  onOpen={() => openBook(book)}
                />
              ))}
            </div>
          </section>
        </>
      )}

      <div className="mt-auto p-3">
        <div className="rounded-xl border border-border/60 bg-card/60 p-3 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-md bg-primary/10 text-primary">
              <ShieldCheckIcon className="size-3.5" strokeWidth={1.9} />
            </span>
            <p className="text-[11px] font-semibold">{t('sidebar.localTitle')}</p>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">
            {t('sidebar.localDescription')}
          </p>
          <div className="mt-2.5 flex items-center gap-1.5 border-t border-border/50 pt-2 text-[10px] text-muted-foreground/80">
            <HardDriveIcon className="size-3" strokeWidth={1.8} />
            {t('sidebar.localStorage')}
          </div>
        </div>
      </div>
    </aside>
  )
}
