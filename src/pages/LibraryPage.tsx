import {
  FileSearchIcon,
  FolderOpenIcon,
  FolderUpIcon,
  Grid2X2Icon,
  ListIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  TagIcon,
  XIcon,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookCard } from '@/components/library/BookCard'
import { EditBookDialog } from '@/components/library/EditBookDialog'
import { EmptyLibrary } from '@/components/library/EmptyLibrary'
import { FullTextSearchDialog } from '@/components/library/FullTextSearchDialog'
import { LibraryFilters } from '@/components/library/LibraryFilters'
import { RecentReadingSection } from '@/components/library/RecentReadingSection'
import { TagManagerDialog } from '@/components/library/TagManagerDialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { EmptySearch, PageLoading } from '@/components/ui/page-state'
import { StatusMessage } from '@/components/ui/status-message'
import {
  formatImportFeedback,
  importBookPaths,
  importFolderFromDialog,
  importFromDialog,
} from '@/lib/importBooks'
import { generateMissingPdfCovers } from '@/lib/generatePdfCovers'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/stores/app-store'
import { isDefaultLibraryFilters } from '@/types/library'
import type { Book } from '@/types/electron'
import type { LibrarySearchHit } from '@/types/library'
import type { StatusVariant } from '@/components/ui/status-message'

type ImportFeedback = {
  variant: StatusVariant
  title?: string
  message: string
  details: string[]
}

function CoverSyncBanner({
  refreshLibrary,
}: {
  refreshLibrary: () => Promise<void>
}) {
  const [syncing, setSyncing] = useState(true)

  useEffect(() => {
    let cancelled = false
    void generateMissingPdfCovers()
      .then((n) => {
        if (cancelled || n === 0) return
        void refreshLibrary()
      })
      .finally(() => {
        if (!cancelled) setSyncing(false)
      })
    return () => {
      cancelled = true
    }
  }, [refreshLibrary])

  const { t } = useTranslation()

  if (!syncing) return null

  return (
    <p className="text-center text-[11px] text-muted-foreground">
      {t('library.pdfCoverSync')}
    </p>
  )
}

export function LibraryPage() {
  const { t } = useTranslation()
  const books = useAppStore((s) => s.books)
  const recentBooks = useAppStore((s) => s.recentBooks)
  const loading = useAppStore((s) => s.loading)
  const importing = useAppStore((s) => s.importing)
  const error = useAppStore((s) => s.error)
  const searchQuery = useAppStore((s) => s.searchQuery)
  const libraryView = useAppStore((s) => s.libraryView)
  const libraryFormatFilter = useAppStore((s) => s.libraryFormatFilter)
  const libraryStatusFilter = useAppStore((s) => s.libraryStatusFilter)
  const libraryTagFilter = useAppStore((s) => s.libraryTagFilter)
  const setSearchQuery = useAppStore((s) => s.setSearchQuery)
  const setLibraryView = useAppStore((s) => s.setLibraryView)
  const refreshLibrary = useAppStore((s) => s.refreshLibrary)
  const loadBooks = useAppStore((s) => s.loadBooks)
  const setImporting = useAppStore((s) => s.setImporting)
  const setPage = useAppStore((s) => s.setPage)
  const setCurrentBookId = useAppStore((s) => s.setCurrentBookId)
  const setPendingReaderJump = useAppStore((s) => s.setPendingReaderJump)
  const toggleFavorite = useAppStore((s) => s.toggleFavorite)
  const clearRecentReading = useAppStore((s) => s.clearRecentReading)
  const tags = useAppStore((s) => s.tags)
  const loadTags = useAppStore((s) => s.loadTags)

  const [dragActive, setDragActive] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<Book | null>(null)
  const [editTarget, setEditTarget] = useState<Book | null>(null)
  const [tagManagerOpen, setTagManagerOpen] = useState(false)
  const [fullTextOpen, setFullTextOpen] = useState(false)
  const [importFeedback, setImportFeedback] = useState<ImportFeedback | null>(
    null,
  )

  const showRecentSection = isDefaultLibraryFilters({
    searchQuery,
    libraryFormatFilter,
    libraryStatusFilter,
    libraryTagFilter,
  })
  const readingCount = books.filter((book) => {
    const progress = book.progress_percent ?? 0
    return progress > 0 && progress < 100
  }).length

  useEffect(() => {
    void refreshLibrary()
    void loadTags()
  }, [refreshLibrary, loadTags])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadBooks()
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery, loadBooks])

  const runImport = useCallback(
    async (runner: () => Promise<ImportFeedback | null>) => {
      setImportFeedback(null)
      setImporting(true)
      try {
        const feedback = await runner()
        if (feedback) setImportFeedback(feedback)
        await refreshLibrary()
        await loadTags()
      } catch (err) {
        setImportFeedback({
          variant: 'error',
          title: t('import.failedTitle'),
          message: err instanceof Error ? err.message : t('common.unknownError'),
          details: [],
        })
      } finally {
        setImporting(false)
      }
    },
    [loadTags, refreshLibrary, setImporting, t],
  )

  const handleImport = useCallback(async () => {
    await runImport(async () => {
      const result = await importFromDialog()
      if (!result) return null
      return formatImportFeedback(result)
    })
  }, [runImport])

  const handleImportFolder = useCallback(async () => {
    await runImport(async () => {
      const result = await importFolderFromDialog()
      if (!result) return null
      return formatImportFeedback(result)
    })
  }, [runImport])

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault()
      setDragActive(false)
      if (!window.electronAPI) return

      const paths = Array.from(e.dataTransfer.files)
        .map((f) => window.electronAPI.getPathForFile(f))
        .filter(Boolean)
      if (paths.length === 0) return

      await runImport(async () => {
        const result = await importBookPaths(paths)
        return formatImportFeedback(result)
      })
    },
    [runImport],
  )

  const handleOpen = (book: Book) => {
    setCurrentBookId(book.id)
    setPage('reader')
  }

  const handleToggleFavorite = (book: Book) => {
    void toggleFavorite(book.id, (book.is_favorite ?? 0) !== 1)
  }

  const handleSearchSelect = useCallback(
    (hit: LibrarySearchHit) => {
      setPendingReaderJump({
        bookId: hit.bookId,
        position: hit.location,
      })
      setCurrentBookId(hit.bookId)
      setFullTextOpen(false)
      setPage('reader')
    },
    [setCurrentBookId, setPage, setPendingReaderJump],
  )

  const handleLibraryChanged = useCallback(async () => {
    await refreshLibrary()
    await loadTags()
    const state = useAppStore.getState()
    if (
      state.libraryTagFilter &&
      !state.tags.some((tag) => tag.id === state.libraryTagFilter)
    ) {
      await state.setLibraryTagFilter('')
    }
  }, [loadTags, refreshLibrary])

  const handleClearRecent = (book: Book) => {
    void clearRecentReading(book.id)
  }

  const handleRemoveConfirm = async () => {
    if (!removeTarget || !window.electronAPI) return
    await window.electronAPI.removeBook(removeTarget.id)
    setRemoveTarget(null)
    await refreshLibrary()
  }

  const hasActiveFilters =
    libraryFormatFilter !== 'all' ||
    libraryStatusFilter !== 'all' ||
    !!libraryTagFilter
  const showEmptyLibrary =
    !loading &&
    !importing &&
    books.length === 0 &&
    !searchQuery.trim() &&
    !hasActiveFilters
  const showEmptySearch =
    !loading && !importing && books.length === 0 && !!searchQuery.trim()
  const showEmptyFilter =
    !loading &&
    !importing &&
    books.length === 0 &&
    !searchQuery.trim() &&
    hasActiveFilters

  return (
    <div
      data-testid="library-page"
      className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(e) => {
        e.preventDefault()
        if (!importing) setDragActive(true)
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        if (!importing) void handleDrop(e)
      }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-5 pt-6 pb-10 sm:px-7 lg:px-9">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.22em] text-primary/85 uppercase">
                <SparklesIcon className="size-3" strokeWidth={1.9} />
                {t('library.collectionEyebrow')}
              </p>
              <h1 className="mt-2 font-serif text-[27px] leading-tight font-semibold tracking-tight text-balance">
                {t('library.pageTitle')}
              </h1>
              <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-muted-foreground">
                {books.length > 0
                  ? t('library.pageSubtitle', {
                      count: books.length,
                      reading: readingCount,
                    })
                  : t('library.pageSubtitleEmpty')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                data-testid="library-fulltext-button"
                size="lg"
                variant="outline"
                className="h-10 rounded-xl px-3.5"
                onClick={() => setFullTextOpen(true)}
              >
                <FileSearchIcon className="size-4" strokeWidth={1.8} />
                <span className="hidden sm:inline">
                  {t('library.fullTextSearch')}
                </span>
              </Button>
              <Button
                data-testid="import-folder-button"
                size="lg"
                variant="outline"
                className="h-10 rounded-xl px-3.5"
                onClick={() => void handleImportFolder()}
                disabled={importing}
              >
                <FolderOpenIcon className="size-4" strokeWidth={1.8} />
                <span className="hidden sm:inline">
                  {t('library.importFolder')}
                </span>
              </Button>
              <Button
                data-testid="import-button"
                size="lg"
                className="h-10 rounded-xl px-4 shadow-sm"
                onClick={() => void handleImport()}
                disabled={importing}
              >
                <PlusIcon className="size-4" strokeWidth={2} />
                {importing ? t('common.importing') : t('common.import')}
              </Button>
            </div>
          </header>

          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-card/70 p-2 shadow-xs backdrop-blur-sm">
            <div className="relative min-w-[210px] flex-1">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/80"
                strokeWidth={1.8}
              />
              <Input
                data-testid="library-search"
                className="h-9 border-0 bg-muted/40 pr-9 pl-9 shadow-none hover:bg-muted/60 focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-ring/30 dark:bg-muted/30"
                placeholder={t('library.searchHint')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                disabled={importing}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label={t('common.clear')}
                  onClick={() => setSearchQuery('')}
                >
                  <XIcon className="size-3.5" />
                </button>
              )}
            </div>

            <div className="hidden h-6 w-px bg-border/70 sm:block" />

            <div className="flex items-center gap-0.5 rounded-lg bg-muted/50 p-1">
              <button
                type="button"
                data-testid="library-view-grid"
                aria-label={t('library.gridView')}
                aria-pressed={libraryView === 'grid'}
                disabled={importing}
                className={cn(
                  'grid size-7 place-items-center rounded-md outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
                  libraryView === 'grid'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                onClick={() => void setLibraryView('grid')}
              >
                <Grid2X2Icon className="size-3.5" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                data-testid="library-view-list"
                aria-label={t('library.listView')}
                aria-pressed={libraryView === 'list'}
                disabled={importing}
                className={cn(
                  'grid size-7 place-items-center rounded-md outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
                  libraryView === 'list'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                onClick={() => void setLibraryView('list')}
              >
                <ListIcon className="size-3.5" strokeWidth={1.8} />
              </button>
            </div>

            <LibraryFilters tags={tags} />
            <Button
              data-testid="tag-manage-button"
              size="sm"
              variant="ghost"
              className="h-9 gap-1.5 rounded-lg px-2.5 text-[11px] text-muted-foreground hover:text-foreground"
              aria-label={t('library.manageTags')}
              onClick={() => setTagManagerOpen(true)}
            >
              <TagIcon className="size-3.5" strokeWidth={1.8} />
              <span className="hidden xl:inline">{t('library.manageTags')}</span>
            </Button>
          </div>

          {importing && (
            <StatusMessage variant="info" title={t('library.importingTitle')}>
              {t('library.importingMessage')}
            </StatusMessage>
          )}

          {importFeedback && !importing && (
            <StatusMessage
              variant={importFeedback.variant}
              title={importFeedback.title}
            >
              <p>{importFeedback.message}</p>
              {importFeedback.details.length > 0 && (
                <ul className="mt-2 list-inside list-disc space-y-0.5">
                  {importFeedback.details.slice(0, 5).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                  {importFeedback.details.length > 5 && (
                    <li>
                      {t('common.moreItems', {
                        count: importFeedback.details.length - 5,
                      })}
                    </li>
                  )}
                </ul>
              )}
            </StatusMessage>
          )}

          {error && (
            <StatusMessage variant="error" title={t('library.loadFailed')}>
              {error}
            </StatusMessage>
          )}

          {loading && books.length === 0 && recentBooks.length === 0 ? (
            <PageLoading message={t('library.loading')} />
          ) : showEmptyLibrary ? (
            <EmptyLibrary
              onImport={() => void handleImport()}
              dragActive={dragActive}
              disabled={importing}
            />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-7">
              {showRecentSection && recentBooks.length > 0 && (
                <RecentReadingSection
                  books={recentBooks}
                  view={libraryView}
                  onOpen={handleOpen}
                  onToggleFavorite={handleToggleFavorite}
                  onClearRecent={handleClearRecent}
                />
              )}

              {showEmptySearch ? (
                <EmptySearch query={searchQuery.trim()} />
              ) : showEmptyFilter ? (
                <StatusMessage variant="info" title={t('library.filterEmptyTitle')}>
                  {t('library.filterEmptyDescription')}
                </StatusMessage>
              ) : books.length > 0 ? (
                <section
                  data-testid="library-section"
                  data-view={libraryView}
                  aria-labelledby="library-all-heading"
                  className="flex flex-col gap-4"
                >
                  <header className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-3">
                    <div className="flex items-center gap-2">
                      <h2
                        id="library-all-heading"
                        className="font-serif text-[17px] font-semibold"
                      >
                        {t('library.allBooksTitle')}
                      </h2>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                        {books.length}
                      </span>
                    </div>
                  </header>
                  <div
                    data-testid="library-books"
                    data-view={libraryView}
                    className={
                      libraryView === 'grid'
                        ? 'grid auto-rows-min grid-cols-[repeat(auto-fill,minmax(164px,1fr))] gap-4 xl:gap-5'
                        : 'flex flex-col gap-2'
                    }
                  >
                    {books.map((book) => (
                      <BookCard
                        key={book.id}
                        book={book}
                        view={libraryView}
                        onOpen={handleOpen}
                        onRemove={setRemoveTarget}
                        onToggleFavorite={handleToggleFavorite}
                        onEdit={setEditTarget}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          )}

          <CoverSyncBanner refreshLibrary={refreshLibrary} />
        </div>
      </div>

      {dragActive && books.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-background/70 p-8 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-primary bg-card/95 px-14 py-12 text-center shadow-lg">
            <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
              <FolderUpIcon className="size-6" strokeWidth={1.6} />
            </span>
            <p className="font-serif text-xl font-semibold">
              {t('library.dropTitle')}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {t('library.dropHint')}
            </p>
          </div>
        </div>
      )}

      <Dialog open={!!removeTarget} onOpenChange={() => setRemoveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('library.removeTitle')}</DialogTitle>
            <DialogDescription>
              {t('library.removeDescription', { title: removeTarget?.title })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="destructive" onClick={() => void handleRemoveConfirm()}>
              {t('common.remove')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EditBookDialog
        key={editTarget?.id ?? 'closed'}
        book={editTarget}
        allTags={tags}
        onOpenChange={(open) => !open && setEditTarget(null)}
        onSaved={handleLibraryChanged}
      />

      <TagManagerDialog
        open={tagManagerOpen}
        tags={tags}
        onOpenChange={setTagManagerOpen}
        onChanged={handleLibraryChanged}
      />

      <FullTextSearchDialog
        open={fullTextOpen}
        onOpenChange={setFullTextOpen}
        onSelect={handleSearchSelect}
      />
    </div>
  )
}
