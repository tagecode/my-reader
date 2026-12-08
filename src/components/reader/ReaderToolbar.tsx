import {
  ArrowLeftIcon,
  BookmarkPlusIcon,
  ListTreeIcon,
  SearchIcon,
  Settings2Icon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { WindowControls } from '@/components/layout/WindowControls'
import { Button } from '@/components/ui/button'
import { isMac } from '@/lib/platform'
import { cn, formatPercent } from '@/lib/utils'
import type { Book } from '@/types/electron'

interface ReaderToolbarProps {
  book: Book
  subtitle?: string
  progressPercent: number
  onBack: () => void
  onToggleSidebar?: () => void
  sidebarOpen?: boolean
  onAddBookmark?: () => void
  onSearch?: () => void
  searchOpen?: boolean
  onToggleSettings?: () => void
  settingsOpen?: boolean
}

export function ReaderToolbar({
  book,
  subtitle,
  progressPercent,
  onBack,
  onToggleSidebar,
  sidebarOpen,
  onAddBookmark,
  onSearch,
  searchOpen,
  onToggleSettings,
  settingsOpen,
}: ReaderToolbarProps) {
  const { t } = useTranslation()

  return (
    <header
      className={cn(
        'app-drag relative z-30 flex h-11 shrink-0 items-center gap-1.5 border-b border-border/60 bg-background/85 px-2.5 backdrop-blur-xl',
        isMac && 'pl-[88px]',
      )}
    >
      <Button
        variant="ghost"
        size="icon"
        data-testid="reader-back"
        className="app-no-drag size-8 rounded-lg"
        onClick={onBack}
        aria-label={t('reader.backToLibrary')}
        title={t('reader.backToLibrary')}
      >
        <ArrowLeftIcon className="size-4" strokeWidth={1.9} />
      </Button>

      <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-border/70" />

      <div className="min-w-0 flex-1">
        <h1 className="truncate font-serif text-[13.5px] leading-tight font-semibold tracking-tight">
          {book.title}
        </h1>
        <p
          data-testid="reader-subtitle"
          className="truncate text-[10.5px] leading-tight text-muted-foreground"
        >
          {subtitle ?? book.author ?? t('common.unknownAuthor')} ·{' '}
          {formatPercent(progressPercent)}
        </p>
      </div>

      <div className="app-no-drag flex shrink-0 items-center gap-0.5 rounded-xl border border-border/50 bg-card/60 p-0.5 shadow-xs">
        {onSearch && (
          <Button
            data-testid="reader-search"
            variant="ghost"
            size="icon"
            className={cn(
              'size-7 rounded-lg',
              searchOpen && 'bg-primary-soft text-primary hover:bg-primary-soft',
            )}
            onClick={onSearch}
            aria-label={t('reader.search')}
            aria-expanded={searchOpen}
            title={t('reader.search')}
          >
            <SearchIcon className="size-4" strokeWidth={1.8} />
          </Button>
        )}
        {onAddBookmark && (
          <Button
            data-testid="reader-add-bookmark"
            variant="ghost"
            size="icon"
            className="size-7 rounded-lg"
            onClick={onAddBookmark}
            aria-label={t('reader.addBookmark')}
            title={t('reader.addBookmark')}
          >
            <BookmarkPlusIcon className="size-4" strokeWidth={1.8} />
          </Button>
        )}
        {onToggleSidebar && (
          <Button
            data-testid="reader-sidebar"
            variant="ghost"
            size="icon"
            className={cn(
              'size-7 rounded-lg',
              sidebarOpen && 'bg-primary-soft text-primary hover:bg-primary-soft',
            )}
            onClick={onToggleSidebar}
            aria-label={t('reader.sidebar')}
            aria-expanded={sidebarOpen}
            title={t('reader.sidebar')}
          >
            <ListTreeIcon className="size-4" strokeWidth={1.8} />
          </Button>
        )}
        {onToggleSettings && (
          <Button
            variant="ghost"
            size="icon"
            data-testid="reader-settings"
            className={cn(
              'size-7 rounded-lg',
              settingsOpen && 'bg-primary-soft text-primary hover:bg-primary-soft',
            )}
            onClick={onToggleSettings}
            aria-label={t('reader.readerSettings')}
            aria-expanded={settingsOpen}
            title={t('reader.readerSettings')}
          >
            <Settings2Icon className="size-4" strokeWidth={1.8} />
          </Button>
        )}
      </div>

      <WindowControls className="-mr-2.5" />
    </header>
  )
}
