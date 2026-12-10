import { BookOpenIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WindowControls } from '@/components/layout/WindowControls'
import { EpubReader } from '@/components/reader/EpubReader'
import { PdfReader } from '@/components/reader/PdfReader'
import {
  ReaderSidebar,
  type ReaderSidebarTab,
} from '@/components/reader/ReaderSidebar'
import { ReaderSettingsPanel } from '@/components/reader/ReaderSettingsPanel'
import { getReaderTypography } from '@/lib/reader-typography'
import { ReaderToolbar } from '@/components/reader/ReaderToolbar'
import { TxtReader } from '@/components/reader/TxtReader'
import { PageError, PageLoading } from '@/components/ui/page-state'
import { parseBookmarkPosition, useBookmarks } from '@/hooks/useBookmarks'
import { isMac } from '@/lib/platform'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/stores/app-store'
import type { Book, Bookmark } from '@/types/electron'
import type {
  ReaderNavigationHandle,
  ReaderSearchHit,
  TocItem,
} from '@/types/reader-navigation'

type LoadState = 'loading' | 'ready' | 'error'

const FOLIATE_FORMATS = new Set<Book['format']>([
  'epub',
  'mobi',
  'azw3',
  'fb2',
  'cbz',
])

function patchSetting(key: string, value: string) {
  useAppStore.setState((state) => ({
    settings: { ...state.settings, [key]: value },
  }))
  void window.electronAPI?.setSetting(key, value)
}

function ReaderShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="flex h-full flex-col bg-background">
      <div
        className={cn(
          'app-drag flex h-11 shrink-0 items-center gap-2 border-b border-border/60 bg-background/85 px-2.5 backdrop-blur-xl',
          isMac && 'pl-[88px]',
        )}
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground shadow-xs">
          <BookOpenIcon className="size-3.5" strokeWidth={1.9} />
        </span>
        <span className="truncate text-[12px] font-medium text-muted-foreground">
          {t('app.name')}
        </span>
        <div className="min-w-0 flex-1" />
        <WindowControls className="-mr-2.5" />
      </div>
      {children}
    </div>
  )
}

type ReaderSettingKey =
  | 'fontSize'
  | 'readingWidth'
  | 'fontFamily'
  | 'lineHeight'
  | 'paragraphSpacing'
  | 'pageMargin'

type BookReaderSettings = Partial<Record<ReaderSettingKey, string>>

function ReaderContent({ bookId }: { bookId: string }) {
  const { t } = useTranslation()
  const globalSettings = useAppStore((s) => s.settings)
  const setPage = useAppStore((s) => s.setPage)
  const setCurrentBookId = useAppStore((s) => s.setCurrentBookId)
  const pendingReaderJump = useAppStore((s) => s.pendingReaderJump)
  const setPendingReaderJump = useAppStore((s) => s.setPendingReaderJump)
  const [bookSettings, setBookSettings] = useState<BookReaderSettings | null>(
    null,
  )

  const settings = useMemo(
    () => (bookSettings ? { ...globalSettings, ...bookSettings } : globalSettings),
    [bookSettings, globalSettings],
  )
  const fontSize = Number(settings.fontSize ?? 18)
  const readingWidth = Number(settings.readingWidth ?? 720)
  const typography = getReaderTypography(settings)
  const customTypography = bookSettings !== null

  const navRef = useRef<ReaderNavigationHandle>(null)

  const [book, setBook] = useState<Book | null>(null)
  const [fileUrl, setFileUrl] = useState<string | null>(null)
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [progressPercent, setProgressPercent] = useState(0)
  const [locationLabel, setLocationLabel] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [showSidebar, setShowSidebar] = useState(false)
  const [sidebarTab, setSidebarTab] = useState<ReaderSidebarTab>('bookmarks')
  const [toc, setToc] = useState<TocItem[]>([])
  const activeTocHref = useMemo(() => {
    const exact = toc.find((item) => item.label === locationLabel)
    if (exact) return exact.href
    if (book?.format !== 'pdf') return undefined
    const currentPage = Number(locationLabel.match(/\d+/)?.[0] ?? 0)
    if (!currentPage) return undefined
    const flatten = (items: TocItem[]): TocItem[] =>
      items.flatMap((item) => [
        item,
        ...(item.subitems ? flatten(item.subitems) : []),
      ])
    const candidate = flatten(toc)
      .filter((item) => item.page && item.page <= currentPage)
      .sort((a, b) => (b.page ?? 0) - (a.page ?? 0))[0]
    return candidate?.href
  }, [book?.format, toc, locationLabel])
  const [readerReady, setReaderReady] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchHits, setSearchHits] = useState<ReaderSearchHit[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [activeSearchId, setActiveSearchId] = useState<string | null>(null)

  useEffect(() => {
    if (!bookId) return
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void window.electronAPI?.addReadingTime(bookId, 30)
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [bookId])

  useEffect(() => {
    const pending = pendingReaderJump
    if (!readerReady || !pending || pending.bookId !== bookId) return
    let cancelled = false
    void (async () => {
      const nav = navRef.current
      if (!nav) return
      await nav.goToBookmark(pending.position)
      // 阅读器挂载后的进度恢复可能晚于首次跳转，稍后再落一次目标位置
      await new Promise((resolve) => window.setTimeout(resolve, 220))
      if (!cancelled) await nav.goToBookmark(pending.position)
    })().finally(() => {
      if (!cancelled) setPendingReaderJump(null)
    })
    return () => {
      cancelled = true
    }
  }, [bookId, pendingReaderJump, readerReady, setPendingReaderJump])

  const {
    bookmarks,
    loading: bookmarksLoading,
    addBookmark,
    removeBookmark,
  } = useBookmarks(bookId)

  const showToc = toc.length > 0

  const handleBack = useCallback(() => {
    setCurrentBookId(null)
    setPage('library')
  }, [setCurrentBookId, setPage])

  const handleToggleSidebar = useCallback(() => {
    setShowSettings(false)
    setShowSidebar((open) => {
      if (!open && sidebarTab !== 'search' && toc.length > 0) {
        setSidebarTab('toc')
      }
      return !open
    })
  }, [sidebarTab, toc.length])

  const handleOpenSearch = useCallback(() => {
    setShowSettings(false)
    setShowSidebar(true)
    setSidebarTab('search')
  }, [])

  const handleToggleSettings = useCallback(() => {
    setShowSidebar(false)
    setShowSettings((open) => !open)
  }, [])

  const patchReaderSetting = useCallback(
    (key: ReaderSettingKey, value: string) => {
      if (bookSettings) {
        setBookSettings((prev) => {
          const next = { ...(prev ?? {}), [key]: value }
          void window.electronAPI?.setBookReaderSettings(bookId, next)
          return next
        })
        return
      }
      patchSetting(key, value)
    },
    [bookId, bookSettings],
  )

  const handleToggleCustomTypography = useCallback(() => {
    if (bookSettings) {
      setBookSettings(null)
      void window.electronAPI?.clearBookReaderSettings(bookId)
      return
    }
    const initial: BookReaderSettings = {
      fontSize: String(fontSize),
      readingWidth: String(readingWidth),
      fontFamily: typography.fontFamily,
      lineHeight: String(typography.lineHeight),
      paragraphSpacing: String(typography.paragraphSpacing),
      pageMargin: String(typography.pageMargin),
    }
    setBookSettings(initial)
    void window.electronAPI?.setBookReaderSettings(bookId, initial)
  }, [bookId, bookSettings, fontSize, readingWidth, typography])

  const closePanels = useCallback(() => {
    setShowSidebar(false)
    setShowSettings(false)
  }, [])

  const handleReaderReady = useCallback(() => {
    setReaderReady(true)
  }, [])

  const handleSearchQueryChange = useCallback(
    (value: string) => {
      setSearchQuery(value)
      setSearchHits([])
      setSearching(readerReady && value.trim().length > 0)
      setSearchError(null)
      setActiveSearchId(null)
      navRef.current?.clearSearch()
    },
    [readerReady],
  )

  const handleSearchSelect = useCallback(async (hit: ReaderSearchHit) => {
    setActiveSearchId(hit.id)
    try {
      await navRef.current?.goToSearchHit(hit)
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : t('reader.searchFailed'),
      )
    }
  }, [t])

  useEffect(() => {
    const normalized = searchQuery.trim()
    if (!readerReady || normalized.length === 0) {
      navRef.current?.clearSearch()
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const nav = navRef.current
      if (!nav) return

      setSearching(true)
      setSearchError(null)
      setSearchHits([])
      setActiveSearchId(null)

      void nav
        .search(normalized, {
          signal: controller.signal,
          onHits: (hits) => {
            if (controller.signal.aborted) return
            setSearchHits((prev) => {
              const seen = new Set(prev.map((hit) => hit.id))
              const next = [...prev]
              for (const hit of hits) {
                if (seen.has(hit.id)) continue
                seen.add(hit.id)
                next.push(hit)
              }
              return next.slice(0, 200)
            })
          },
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setSearchError(
              err instanceof Error ? err.message : t('reader.searchFailed'),
            )
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false)
        })
    }, 240)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [readerReady, searchQuery, t])

  const handleAddBookmark = useCallback(async () => {
    const snapshot = navRef.current?.getBookmarkSnapshot()
    if (!snapshot) return

    const label =
      snapshot.label?.trim() ||
      locationLabel.trim() ||
      t('reader.bookmarkDefault', { percent: Math.round(progressPercent) })

    await addBookmark(label, snapshot, progressPercent)
    setShowSettings(false)
    setShowSidebar(true)
    setSidebarTab('bookmarks')
  }, [addBookmark, locationLabel, progressPercent, t])

  const handleTocSelect = useCallback(
    async (href: string) => {
      if (book?.format === 'txt' && href.startsWith('txt:')) {
        const firstByte = Number(href.slice(4))
        if (!Number.isFinite(firstByte)) return
        await navRef.current?.goToBookmark({
          format: 'txt',
          firstByte,
          scrollTop: 0,
        })
        return
      }
      if (book?.format === 'pdf' && href.startsWith('pdf:')) {
        const page = Number(href.slice(4))
        if (!Number.isFinite(page)) return
        await navRef.current?.goToBookmark({ format: 'pdf', page, scrollTop: 0 })
        return
      }
      await navRef.current?.goToBookmark({ format: book?.format ?? 'epub', href })
    },
    [book?.format],
  )

  const handleBookmarkSelect = useCallback(async (bookmark: Bookmark) => {
    const position = parseBookmarkPosition(bookmark.position)
    if (!position) return
    await navRef.current?.goToBookmark(position)
  }, [])

  const handleOpenError = useCallback((msg: string) => {
    setLoadState('error')
    setLoadError(msg)
  }, [])

  useEffect(() => {
    if (!window.electronAPI) return

    let cancelled = false

    const load = async () => {
      try {
        const data = await window.electronAPI.getBook(bookId)
        const b = data as Book | null
        if (cancelled) return

        if (!b) {
          setLoadState('error')
          setLoadError(t('reader.bookMissing'))
          return
        }

        setBook(b)
        const stored = await window.electronAPI?.getBookReaderSettings(bookId)
        if (cancelled) return
        setBookSettings(stored ?? null)
        setProgressPercent(b.progress_percent ?? 0)
        setToc([])
        setReaderReady(false)
        setShowSidebar(false)
        setSidebarTab(FOLIATE_FORMATS.has(b.format) ? 'toc' : 'bookmarks')
        void window.electronAPI.touchLastRead(bookId)

        if (FOLIATE_FORMATS.has(b.format)) {
          const url = await window.electronAPI.toFileUrl(b.file_path)
          if (cancelled) return
          if (!url) {
            setLoadState('error')
            setLoadError(t('reader.epubMissing'))
            return
          }
          setFileUrl(url)
        }

        setLoadState('ready')
      } catch (err) {
        if (cancelled) return
        setLoadState('error')
        setLoadError(
          err instanceof Error ? err.message : t('reader.openFailed'),
        )
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [bookId, t])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        handleOpenSearch()
        return
      }
      if (e.key !== 'Escape') return
      if (showSidebar || showSettings) {
        closePanels()
        return
      }
      handleBack()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closePanels, handleBack, handleOpenSearch, showSettings, showSidebar])

  if (loadState === 'loading') {
    return (
      <ReaderShell>
        <PageLoading message={t('reader.opening')} />
      </ReaderShell>
    )
  }

  if (loadState === 'error' || !book) {
    return (
      <ReaderShell>
        <PageError
          title={t('reader.cannotOpen')}
          message={loadError ?? t('common.unknownError')}
          onBack={handleBack}
        />
      </ReaderShell>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <ReaderToolbar
        book={book}
        subtitle={locationLabel || book.author || undefined}
        progressPercent={progressPercent}
        onBack={handleBack}
        onToggleSidebar={handleToggleSidebar}
        sidebarOpen={showSidebar}
        onAddBookmark={() => void handleAddBookmark()}
        onToggleSettings={handleToggleSettings}
        settingsOpen={showSettings}
        onSearch={handleOpenSearch}
        searchOpen={showSidebar && sidebarTab === 'search'}
      />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {showSidebar && (
          <div className="z-20 flex shrink-0 animate-slide-in-left shadow-xl">
            <ReaderSidebar
              toc={toc}
              showToc={showToc}
              activeTocHref={activeTocHref}
              activeTab={sidebarTab}
              onTabChange={setSidebarTab}
              bookmarks={bookmarks}
              bookmarksLoading={bookmarksLoading}
              onTocSelect={(href) => void handleTocSelect(href)}
              onBookmarkSelect={(b) => void handleBookmarkSelect(b)}
              onBookmarkRemove={(id) => void removeBookmark(id)}
              onClose={closePanels}
              searchQuery={searchQuery}
              onSearchQueryChange={handleSearchQueryChange}
              searchHits={searchHits}
              searching={searching}
              searchError={searchError}
              activeSearchId={activeSearchId}
              onSearchSelect={(hit) => void handleSearchSelect(hit)}
            />
          </div>
        )}

        <div
          className="relative flex min-w-0 flex-1 flex-col overflow-hidden"
          style={{ padding: typography.pageMargin }}
        >
          {FOLIATE_FORMATS.has(book.format) && fileUrl && (
            <EpubReader
              ref={navRef}
              book={book}
              fileUrl={fileUrl}
              fontSize={fontSize}
              readingWidth={readingWidth}
              onProgress={setProgressPercent}
              onLocationLabel={setLocationLabel}
              onTocReady={setToc}
              onOpenError={handleOpenError}
              onReady={handleReaderReady}
            />
          )}
          {book.format === 'txt' && (
            <TxtReader
              ref={navRef}
              book={book}
              fontSize={fontSize}
              readingWidth={readingWidth}
              fontFamily={typography.fontFamily}
              lineHeight={typography.lineHeight}
              onProgress={setProgressPercent}
              onLocationLabel={setLocationLabel}
              onTocReady={setToc}
              onBack={handleBack}
              onReady={handleReaderReady}
            />
          )}
          {book.format === 'pdf' && (
            <PdfReader
              ref={navRef}
              book={book}
              onProgress={setProgressPercent}
              onLocationLabel={setLocationLabel}
              onBack={handleBack}
              onReady={handleReaderReady}
              onTocReady={setToc}
            />
          )}
        </div>

        {showSettings && (
          <div className="z-20 flex shrink-0 animate-slide-in-right shadow-xl">
            <ReaderSettingsPanel
              format={book.format}
              fontSize={fontSize}
              readingWidth={readingWidth}
              fontFamily={typography.fontFamily}
              lineHeight={typography.lineHeight}
              paragraphSpacing={typography.paragraphSpacing}
              pageMargin={typography.pageMargin}
              customTypography={customTypography}
              onToggleCustomTypography={handleToggleCustomTypography}
              onFontSizeChange={(v) => patchReaderSetting('fontSize', String(v))}
              onReadingWidthChange={(v) =>
                patchReaderSetting('readingWidth', String(v))
              }
              onFontFamilyChange={(v) => patchReaderSetting('fontFamily', v)}
              onLineHeightChange={(v) =>
                patchReaderSetting('lineHeight', String(v))
              }
              onParagraphSpacingChange={(v) =>
                patchReaderSetting('paragraphSpacing', String(v))
              }
              onPageMarginChange={(v) =>
                patchReaderSetting('pageMargin', String(v))
              }
              onClose={closePanels}
            />
          </div>
        )}
      </div>
      <footer aria-hidden className="h-[3px] shrink-0 bg-border/40">
        <div
          className="h-full rounded-r-full bg-gradient-to-r from-primary/60 to-primary transition-[width] duration-300"
          style={{ width: `${Math.min(100, progressPercent)}%` }}
        />
      </footer>
    </div>
  )
}

export function ReaderPage() {
  const { t } = useTranslation()
  const currentBookId = useAppStore((s) => s.currentBookId)
  const setPage = useAppStore((s) => s.setPage)
  const setCurrentBookId = useAppStore((s) => s.setCurrentBookId)

  const handleBack = useCallback(() => {
    setCurrentBookId(null)
    setPage('library')
  }, [setCurrentBookId, setPage])

  if (!currentBookId || !window.electronAPI) {
    return (
      <ReaderShell>
        <PageError
          title={t('reader.cannotOpen')}
          message={t('reader.notSelected')}
          onBack={handleBack}
        />
      </ReaderShell>
    )
  }

  return <ReaderContent key={currentBookId} bookId={currentBookId} />
}
