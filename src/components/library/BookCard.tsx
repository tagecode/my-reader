import {
  BookOpenIcon,
  ListXIcon,
  PencilIcon,
  StarIcon,
  Trash2Icon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BookCover } from '@/components/library/BookCover'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn, formatPercent } from '@/lib/utils'
import type { Book } from '@/types/electron'

interface BookCardProps {
  book: Book
  view: 'grid' | 'list'
  onOpen: (book: Book) => void
  onRemove?: (book: Book) => void
  onToggleFavorite?: (book: Book) => void
  onEdit?: (book: Book) => void
  /** 仅从最近阅读列表移除，不删除书库记录 */
  onClearRecent?: (book: Book) => void
  /** 最近阅读区：样式与操作与书库略有区分 */
  section?: 'library' | 'recent'
}

interface BookCoverButtonProps {
  book: Book
  openLabel: string
  onOpen: () => void
  variant: 'grid' | 'list'
}

function BookCoverButton({
  book,
  openLabel,
  onOpen,
  variant,
}: BookCoverButtonProps) {
  const { t } = useTranslation()
  const isList = variant === 'list'

  return (
    <button
      type="button"
      className={cn(
        'group/cover relative shrink-0 cursor-pointer overflow-hidden bg-muted',
        'transition-[box-shadow,transform] duration-300 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        isList
          ? 'h-[4.5rem] w-12 rounded-lg border border-border/60 shadow-xs'
          : 'aspect-[2/3] w-full',
      )}
      onClick={onOpen}
      aria-label={openLabel}
    >
      <BookCover
        book={book}
        className="size-full object-cover transition-transform duration-500 ease-out group-hover/cover:scale-[1.04]"
      />
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-0 flex items-center justify-center',
          'bg-gradient-to-t from-black/55 via-black/0 to-black/0 opacity-0 transition-opacity duration-300 group-hover/cover:opacity-100',
          isList ? 'flex-col gap-0.5' : 'flex-col gap-1.5',
        )}
      >
        <BookOpenIcon
          className={cn(
            'text-white drop-shadow-sm',
            isList ? 'size-4' : 'size-7',
          )}
          strokeWidth={1.7}
        />
        {!isList && (
          <span className="text-[11px] font-medium tracking-wide text-white">
            {t('common.read')}
          </span>
        )}
      </span>
    </button>
  )
}

function TagPills({ tags, max = 2 }: { tags: Book['tags']; max?: number }) {
  if (!tags?.length) return null
  const visible = tags.slice(0, max)
  const rest = tags.length - visible.length
  return (
    <div className="flex flex-wrap items-center gap-1">
      {visible.map((tag) => (
        <span
          key={tag.id}
          className="max-w-[6.5rem] truncate rounded-full bg-primary/8 px-1.5 py-px text-[9px] font-medium text-primary/90"
          title={tag.name}
        >
          {tag.name}
        </span>
      ))}
      {rest > 0 && (
        <span className="text-[9px] text-muted-foreground">+{rest}</span>
      )}
    </div>
  )
}

function ProgressLine({ progress }: { progress: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/10">
        <div
          className="h-full rounded-full bg-primary/85 transition-[width] duration-500"
          style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
        />
      </div>
      <span className="text-[10px] text-muted-foreground tabular-nums">
        {formatPercent(progress)}
      </span>
    </div>
  )
}

export function BookCard({
  book,
  view,
  onOpen,
  onRemove,
  onToggleFavorite,
  onEdit,
  onClearRecent,
  section = 'library',
}: BookCardProps) {
  const { t } = useTranslation()
  const progress = book.progress_percent ?? 0
  const openLabel = t('library.openBookLabel', { title: book.title })
  const author = book.author ?? t('common.unknownAuthor')
  const handleOpen = () => onOpen(book)
  const isRecent = section === 'recent'
  const readLabel = isRecent ? t('common.continueReading') : t('common.read')
  const isFavorite = (book.is_favorite ?? 0) === 1
  const favoriteLabel = isFavorite
    ? t('library.unfavoriteLabel', { title: book.title })
    : t('library.favoriteLabel', { title: book.title })
  const formatLabel = book.format.toUpperCase()

  const favoriteButton = onToggleFavorite ? (
    <Button
      data-testid="book-favorite"
      size="icon"
      variant={isFavorite ? 'secondary' : 'ghost'}
      className={cn(
        'size-8 rounded-lg text-muted-foreground',
        isFavorite && 'text-primary',
      )}
      aria-label={favoriteLabel}
      aria-pressed={isFavorite}
      onClick={() => onToggleFavorite(book)}
    >
      <StarIcon
        className={cn('size-3.5', isFavorite && 'fill-current')}
        strokeWidth={1.8}
      />
    </Button>
  ) : null

  const clearRecentButton =
    isRecent && onClearRecent ? (
      <Button
        data-testid="book-clear-recent"
        size="icon"
        variant="ghost"
        className="size-8 rounded-lg text-muted-foreground"
        aria-label={t('library.clearRecentLabel', { title: book.title })}
        title={t('library.clearRecentHint')}
        onClick={() => onClearRecent(book)}
      >
        <ListXIcon className="size-3.5" strokeWidth={1.8} />
      </Button>
    ) : null

  if (isRecent && view === 'grid') {
    return (
      <div
        data-testid="book-card"
        data-book-id={book.id}
        data-format={book.format}
        className={cn(
          'group relative flex items-center gap-3 rounded-2xl border border-border/60 bg-card p-2.5 shadow-xs',
          'transition-[border-color,box-shadow,transform] duration-200',
          'hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-sm',
        )}
      >
        <button
          type="button"
          className="relative h-[4.5rem] w-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-border/60 bg-muted shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          onClick={handleOpen}
          aria-label={openLabel}
        >
          <BookCover
            book={book}
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-0.5 pr-1">
          <button
            type="button"
            className="min-w-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            onClick={handleOpen}
          >
            <h3
              className="line-clamp-2 pr-12 font-serif text-[13.5px] leading-snug font-semibold transition-colors group-hover:text-primary"
              title={book.title}
            >
              {book.title}
            </h3>
            <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground">
              {author}
            </p>
          </button>
          <ProgressLine progress={progress} />
        </div>
        <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5">
          {onToggleFavorite && (
            <Button
              data-testid="book-favorite"
              size="icon"
              variant="ghost"
              className={cn(
                'size-6 rounded-md text-muted-foreground/80 hover:bg-muted hover:text-primary',
                isFavorite && 'text-primary',
              )}
              aria-label={favoriteLabel}
              aria-pressed={isFavorite}
              onClick={() => onToggleFavorite(book)}
            >
              <StarIcon
                className={cn('size-3', isFavorite && 'fill-current')}
                strokeWidth={1.8}
              />
            </Button>
          )}
          {clearRecentButton && (
            <Button
              data-testid="book-clear-recent"
              size="icon"
              variant="ghost"
              className="size-6 rounded-md text-muted-foreground/80 hover:bg-muted hover:text-destructive"
              aria-label={t('library.clearRecentLabel', { title: book.title })}
              title={t('library.clearRecentHint')}
              onClick={() => onClearRecent?.(book)}
            >
              <ListXIcon className="size-3" strokeWidth={1.8} />
            </Button>
          )}
        </div>
      </div>
    )
  }

  if (view === 'list') {
    return (
      <div
        data-testid="book-card"
        data-book-id={book.id}
        data-format={book.format}
        className={cn(
          'group flex items-center gap-4 rounded-xl border border-border/60 bg-card px-3.5 py-3 shadow-xs',
          'transition-[border-color,box-shadow,background-color] duration-200',
          'hover:border-primary/25 hover:shadow-sm',
        )}
      >
        <BookCoverButton
          book={book}
          openLabel={openLabel}
          onOpen={handleOpen}
          variant="list"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <p className="truncate font-serif text-[15px] font-semibold transition-colors group-hover:text-primary">
              {book.title}
            </p>
            <span className="shrink-0 rounded-full border border-border/70 bg-surface px-1.5 py-px text-[9px] font-medium tracking-wide text-muted-foreground">
              {formatLabel}
            </span>
            {isFavorite && (
              <StarIcon
                className="size-3 shrink-0 fill-primary text-primary"
                aria-hidden
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="max-w-[40%] truncate text-[11px] text-muted-foreground">
              {author}
            </p>
            {!isRecent && <TagPills tags={book.tags} max={3} />}
          </div>
          <div className="max-w-xs">
            <ProgressLine progress={progress} />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            data-testid="book-read"
            size="sm"
            className="h-8 rounded-lg px-3.5 text-xs"
            onClick={() => onOpen(book)}
          >
            <BookOpenIcon className="size-3.5" strokeWidth={1.8} />
            {readLabel}
          </Button>
          {favoriteButton}
          {clearRecentButton}
          {onEdit && !isRecent && (
            <Button
              data-testid="book-edit"
              size="icon"
              variant="ghost"
              className="size-8 rounded-lg text-muted-foreground"
              aria-label={t('library.editBook')}
              onClick={() => onEdit(book)}
            >
              <PencilIcon className="size-3.5" strokeWidth={1.8} />
            </Button>
          )}
          {onRemove && !isRecent && (
            <Button
              data-testid="book-remove"
              size="icon"
              variant="ghost"
              className="size-8 rounded-lg text-muted-foreground hover:text-destructive"
              aria-label={t('library.removeTitle')}
              onClick={() => onRemove(book)}
            >
              <Trash2Icon className="size-3.5" strokeWidth={1.8} />
            </Button>
          )}
        </div>
      </div>
    )
  }

  return (
    <Card
      data-testid="book-card"
      data-book-id={book.id}
      data-format={book.format}
      className={cn(
        'group relative gap-0 overflow-hidden rounded-2xl border-border/60 bg-card py-0 shadow-xs',
        'transition-[transform,box-shadow,border-color] duration-300 ease-out',
        'hover:-translate-y-1 hover:border-primary/20 hover:shadow-md',
      )}
    >
      <div className="relative">
        <BookCoverButton
          book={book}
          openLabel={openLabel}
          onOpen={handleOpen}
          variant="grid"
        />
        <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-full border border-white/25 bg-black/45 px-2 py-0.5 text-[9px] font-medium tracking-wide text-white backdrop-blur-sm">
          {formatLabel}
        </span>
        <div className="absolute top-2 right-2 flex items-center gap-1">
          {onEdit && !isRecent && (
            <Button
              data-testid="book-edit"
              size="icon"
              variant="ghost"
              className="size-6 rounded-md border border-white/25 bg-black/35 text-white backdrop-blur-sm hover:bg-black/50 hover:text-white"
              aria-label={t('library.editBook')}
              onClick={() => onEdit(book)}
            >
              <PencilIcon className="size-3" strokeWidth={1.8} />
            </Button>
          )}
          {isFavorite && (
            <span
              className="grid size-6 place-items-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-sm"
              title={t('library.statusFavorite')}
            >
              <StarIcon className="size-3 fill-current" strokeWidth={1.8} />
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 px-3.5 pt-3 pb-3.5">
        <div className="flex flex-col gap-0.5">
          <h3
            className="line-clamp-2 font-serif text-[14.5px] leading-snug font-semibold transition-colors group-hover:text-primary"
            title={book.title}
          >
            {book.title}
          </h3>
          <p className="truncate text-[11px] text-muted-foreground">{author}</p>
          {!isRecent && <TagPills tags={book.tags} />}
        </div>

        <ProgressLine progress={progress} />

        <div className="mt-0.5 flex items-center gap-1">
          <Button
            data-testid="book-read"
            className="h-8 flex-1 rounded-lg text-xs"
            size="sm"
            onClick={() => onOpen(book)}
          >
            <BookOpenIcon className="size-3.5" strokeWidth={1.8} />
            {readLabel}
          </Button>
          {favoriteButton}
          {clearRecentButton}
          {onRemove && !isRecent && (
            <Button
              data-testid="book-remove"
              size="icon"
              variant="ghost"
              className="size-8 rounded-lg text-muted-foreground hover:text-destructive"
              aria-label={t('library.removeTitle')}
              onClick={() => onRemove(book)}
            >
              <Trash2Icon className="size-3.5" strokeWidth={1.8} />
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
