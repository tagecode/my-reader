import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { PageError, PageLoading } from '@/components/ui/page-state'
import { readerFontStack, type ReaderFontFamily } from '@/lib/reader-typography'
import { useReadingProgress } from '@/hooks/useReadingProgress'
import { TXT_ENCODINGS } from '@/lib/txt-encoding'
import type { Book } from '@/types/electron'
import type {
  BookmarkPosition,
  ReaderNavigationHandle,
  ReaderSearchHit,
  ReaderSearchOptions,
  TocItem,
} from '@/types/reader-navigation'

interface TxtReaderProps {
  book: Book
  fontSize: number
  readingWidth: number
  fontFamily?: ReaderFontFamily
  lineHeight?: number
  onProgress: (percent: number) => void
  onBack?: () => void
  onReady?: () => void
  onTocReady?: (toc: TocItem[]) => void
  onLocationLabel?: (label: string) => void
}

interface TxtSegment {
  byteOffset: number
  byteLength: number
  text: string
}

interface TxtSavedPosition {
  encoding?: string
  scrollTop?: number
  firstByte?: number
}

interface TxtChapter {
  title: string
  byteOffset: number
  line: number
}

const MAX_SEGMENTS = 8
const EDGE_THRESHOLD = 480

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function renderWithHighlights(text: string, query: string): ReactNode {
  const normalized = query.trim()
  if (!normalized) return text

  const parts = text.split(new RegExp(`(${escapeRegExp(normalized)})`, 'gi'))
  if (parts.length === 1) return text

  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <mark
        key={index}
        data-search-hit="true"
        className="rounded-[3px] bg-primary/30 text-foreground"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  )
}

function parseSavedPosition(raw: string | undefined): TxtSavedPosition {
  if (!raw) return {}
  try {
    return JSON.parse(raw) as TxtSavedPosition
  } catch {
    return {}
  }
}

export const TxtReader = forwardRef<ReaderNavigationHandle, TxtReaderProps>(
  function TxtReader(
    {
      book,
      fontSize,
      readingWidth,
      fontFamily = 'serif',
      lineHeight = 1.85,
      onProgress,
      onBack,
      onReady,
      onTocReady,
      onLocationLabel,
    },
    ref,
  ) {
  const { t } = useTranslation()
  const scrollRef = useRef<HTMLDivElement>(null)
  const segmentRefs = useRef<Map<number, HTMLSpanElement>>(new Map())
  const loadingLock = useRef(false)
  const restoredRef = useRef(false)
  const pendingScrollRef = useRef<number | 'bottom' | null>(null)
  const scrollAdjustRef = useRef(0)
  const viewportFilledRef = useRef(false)
  const pendingSearchScrollRef = useRef(false)
  const tocRequestRef = useRef(0)
  const lastLocationRef = useRef<string | null>(null)

  const [segments, setSegments] = useState<TxtSegment[]>([])
  const [chapters, setChapters] = useState<TxtChapter[]>([])
  const [encoding, setEncoding] = useState('UTF-8')
  const [totalBytes, setTotalBytes] = useState(0)
  const [chunkBytes, setChunkBytes] = useState(512 * 1024)
  const [chunked, setChunked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingEdge, setLoadingEdge] = useState<'prev' | 'next' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [highlightQuery, setHighlightQuery] = useState('')

  const { loadProgress, saveProgress } = useReadingProgress(book.id)

  const computeReadByte = useCallback(() => {
    if (segments.length === 0 || totalBytes === 0) return 0
    const el = scrollRef.current
    if (!el) return 0
    const first = segments[0]!.byteOffset
    const last = segments[segments.length - 1]!
    const loadedEnd = last.byteOffset + last.byteLength
    const maxScroll = el.scrollHeight - el.clientHeight

    // 内容不足一屏时没有可滚动距离，视口起点就是当前阅读位置
    if (maxScroll <= 0) return first
    const ratio = el.scrollTop / maxScroll
    return Math.min(totalBytes, first + (loadedEnd - first) * ratio)
  }, [segments, totalBytes])

  const computeProgress = useCallback(() => {
    const readByte = computeReadByte()
    if (readByte === 0 || totalBytes === 0) return 0
    return Math.min(100, (readByte / totalBytes) * 100)
  }, [computeReadByte, totalBytes])

  const loadToc = useCallback(
    async (enc: string) => {
      if (!window.electronAPI) return
      const requestId = ++tocRequestRef.current
      try {
        const items = await window.electronAPI.getTxtToc(book.file_path, enc)
        if (tocRequestRef.current !== requestId) return
        setChapters(items)
        onTocReady?.(
          items.map((chapter) => ({
            label: chapter.title,
            href: `txt:${chapter.byteOffset}`,
          })),
        )
      } catch {
        if (tocRequestRef.current !== requestId) return
        setChapters([])
        onTocReady?.([])
      }
    },
    [book.file_path, onTocReady],
  )

  const chapterAtByte = useCallback(
    (byteOffset: number) => {
      let current: TxtChapter | null = null
      for (const chapter of chapters) {
        if (chapter.byteOffset > byteOffset) break
        current = chapter
      }
      return current
    },
    [chapters],
  )

  const syncLocation = useCallback(() => {
    const chapter = chapterAtByte(computeReadByte())
    const label = chapter?.title ?? ''
    if (label === lastLocationRef.current) return
    lastLocationRef.current = label
    onLocationLabel?.(label)
  }, [chapterAtByte, computeReadByte, onLocationLabel])

  const saveScrollProgress = useCallback(() => {
    const el = scrollRef.current
    if (!el || segments.length === 0) return
    const percent = computeProgress()
    onProgress(percent)
    syncLocation()
    saveProgress({
      position: {
        encoding,
        firstByte: segments[0]!.byteOffset,
        scrollTop: el.scrollTop,
      },
      progressPercent: percent,
    })
  }, [
    computeProgress,
    encoding,
    onProgress,
    saveProgress,
    segments,
    syncLocation,
  ])

  const fetchChunk = useCallback(
    async (enc: string, byteOffset: number, size: number) => {
      if (!window.electronAPI) {
        throw new Error(i18n.t('errors.appNotReady'))
      }
      return window.electronAPI.readTxtChunk(
        book.file_path,
        enc,
        byteOffset,
        size,
      )
    },
    [book.file_path],
  )

  const fillViewport = useCallback(
    async (
      enc: string,
      size: number,
      fileSize: number,
      current: TxtSegment[],
    ) => {
      const el = scrollRef.current
      if (!el) return current

      let merged = [...current]
      let last = merged[merged.length - 1]
      while (
        last &&
        last.byteOffset + last.byteLength < fileSize &&
        el.scrollHeight < el.clientHeight * 1.5
      ) {
        const chunk = await fetchChunk(enc, last.byteOffset + last.byteLength, size)
        if (!chunk.text) break
        merged = [...merged, {
          byteOffset: chunk.byteOffset,
          byteLength: chunk.byteLength,
          text: chunk.text,
        }]
        last = merged[merged.length - 1]
      }
      return merged
    },
    [fetchChunk],
  )

  const bootstrap = useCallback(
    async (enc: string, startByte = 0, scrollTop = 0) => {
      if (!window.electronAPI) return

      setError(null)
      setSegments([])
      restoredRef.current = false
      viewportFilledRef.current = false
      pendingScrollRef.current = scrollTop

      const info = await window.electronAPI.getTxtInfo(book.file_path)
      setTotalBytes(info.totalBytes)
      setChunkBytes(info.chunkBytes)
      // 从章节/书签位置进入时也走分块模式，保证内容从目标字节开始且可向上补读
      const useChunks = info.totalBytes > info.chunkBytes || startByte > 0
      setChunked(useChunks)

      if (!useChunks) {
        const full = await window.electronAPI.readTxt(book.file_path, enc)
        setSegments([
          {
            byteOffset: 0,
            byteLength: info.totalBytes,
            text: full.text,
          },
        ])
        return
      }

      const chunk = await fetchChunk(enc, startByte, info.chunkBytes)
      let initial: TxtSegment[] = chunk.text
        ? [{
            byteOffset: chunk.byteOffset,
            byteLength: chunk.byteLength,
            text: chunk.text,
          }]
        : []

      initial = await fillViewport(enc, info.chunkBytes, info.totalBytes, initial)
      setSegments(initial)
    },
    [book.file_path, fetchChunk, fillViewport],
  )

  const appendNext = useCallback(async () => {
    if (loadingLock.current || segments.length === 0) return
    const last = segments[segments.length - 1]!
    if (last.byteOffset + last.byteLength >= totalBytes) return

    loadingLock.current = true
    setLoadingEdge('next')
    try {
      const chunk = await fetchChunk(
        encoding,
        last.byteOffset + last.byteLength,
        chunkBytes,
      )
      if (!chunk.text) return

      setSegments((prev) => {
        const next: TxtSegment[] = [
          ...prev,
          {
            byteOffset: chunk.byteOffset,
            byteLength: chunk.byteLength,
            text: chunk.text,
          },
        ]
        if (next.length <= MAX_SEGMENTS) return next

        const removed = next[0]!
        const removedEl = segmentRefs.current.get(removed.byteOffset)
        scrollAdjustRef.current = removedEl?.offsetHeight ?? 0
        return next.slice(1)
      })
    } finally {
      loadingLock.current = false
      setLoadingEdge(null)
    }
  }, [chunkBytes, encoding, fetchChunk, segments, totalBytes])

  const prependPrev = useCallback(async () => {
    if (loadingLock.current || segments.length === 0) return
    const first = segments[0]!
    if (first.byteOffset === 0) return

    loadingLock.current = true
    setLoadingEdge('prev')
    const el = scrollRef.current
    const prevScrollHeight = el?.scrollHeight ?? 0

    try {
      const start = Math.max(0, first.byteOffset - chunkBytes)
      const chunk = await fetchChunk(encoding, start, chunkBytes)
      if (!chunk.text) return

      setSegments((prev) => {
        const next: TxtSegment[] = [
          {
            byteOffset: chunk.byteOffset,
            byteLength: chunk.byteLength,
            text: chunk.text,
          },
          ...prev,
        ]
        if (next.length <= MAX_SEGMENTS) return next
        return next.slice(0, MAX_SEGMENTS)
      })

      requestAnimationFrame(() => {
        if (el) {
          el.scrollTop += el.scrollHeight - prevScrollHeight
        }
      })
    } finally {
      loadingLock.current = false
      setLoadingEdge(null)
    }
  }, [chunkBytes, encoding, fetchChunk, segments])

  const jumpToEnd = useCallback(async () => {
    if (!chunked || !window.electronAPI) return
    loadingLock.current = true
    setLoadingEdge('next')
    try {
      const start = Math.max(0, totalBytes - chunkBytes)
      const chunk = await fetchChunk(encoding, start, chunkBytes)
      setSegments(
        chunk.text
          ? [{
              byteOffset: chunk.byteOffset,
              byteLength: chunk.byteLength,
              text: chunk.text,
            }]
          : [],
      )
      pendingScrollRef.current = 'bottom'
    } finally {
      loadingLock.current = false
      setLoadingEdge(null)
    }
  }, [chunkBytes, chunked, encoding, fetchChunk, totalBytes])

  const reloadWithEncoding = useCallback(
    async (enc: string) => {
      setEncoding(enc)
      setChapters([])
      onTocReady?.([])
      setLoading(true)
      try {
        await bootstrap(enc, 0, 0)
        void loadToc(enc)
      } catch (err) {
        setError(err instanceof Error ? err.message : i18n.t('reader.txtReadFailed'))
      } finally {
        setLoading(false)
      }
    },
    [bootstrap, loadToc, onTocReady],
  )

  useImperativeHandle(
    ref,
    () => ({
      getBookmarkSnapshot: (): BookmarkPosition | null => {
        const el = scrollRef.current
        if (!el || segments.length === 0) return null
        return {
          format: 'txt',
          label: chapterAtByte(computeReadByte())?.title,
          encoding,
          firstByte: segments[0]!.byteOffset,
          scrollTop: el.scrollTop,
        }
      },
      goToBookmark: async (position: BookmarkPosition) => {
        const enc = position.encoding ?? encoding
        if (enc !== encoding) {
          setEncoding(enc)
          void loadToc(enc)
        }
        setLoading(true)
        try {
          await bootstrap(enc, position.firstByte ?? 0, position.scrollTop ?? 0)
        } catch (err) {
          setError(
            err instanceof Error ? err.message : i18n.t('reader.txtReadFailed'),
          )
        } finally {
          setLoading(false)
        }
      },
      search: async (query: string, options: ReaderSearchOptions) => {
        const normalized = query.trim()
        if (!normalized) return
        if (!window.electronAPI) {
          throw new Error(i18n.t('errors.appNotReady'))
        }

        setHighlightQuery(normalized)

        const result = await window.electronAPI.searchTxt(
          book.file_path,
          encoding,
          normalized,
          200,
        )
        if (options.signal.aborted) return

        const hits: ReaderSearchHit[] = result.hits.map((hit) => ({
          id: `${hit.byteOffset}:${hit.line}`,
          label: t('reader.searchLine', { line: hit.line }),
          excerpt: hit.excerpt,
          position: {
            format: 'txt',
            encoding,
            firstByte: hit.byteOffset,
            scrollTop: 0,
          },
        }))
        if (hits.length > 0) options.onHits(hits)
      },
      goToSearchHit: async (hit: ReaderSearchHit) => {
        const enc = hit.position.encoding ?? encoding
        const firstByte = hit.position.firstByte
        if (typeof firstByte !== 'number') return

        pendingSearchScrollRef.current = true
        setEncoding(enc)
        setLoading(true)
        try {
          await bootstrap(enc, firstByte, 0)
        } catch (err) {
          setError(
            err instanceof Error ? err.message : i18n.t('reader.txtReadFailed'),
          )
        } finally {
          setLoading(false)
        }
      },
      clearSearch: () => {
        setHighlightQuery('')
      },
    }),
    [
      bootstrap,
      book.file_path,
      chapterAtByte,
      computeReadByte,
      encoding,
      loadToc,
      segments,
      t,
    ],
  )

  useEffect(() => {
    const init = async () => {
      if (!window.electronAPI) return
      setLoading(true)
      setError(null)
      try {
        const saved = await loadProgress()
        const pos = parseSavedPosition(saved?.position)
        let enc = 'UTF-8'
        if (pos.encoding) {
          enc = pos.encoding
        } else {
          enc = await window.electronAPI.detectTxtEncoding(book.file_path)
        }
        setEncoding(enc)
        void loadToc(enc)
        await bootstrap(enc, pos.firstByte ?? 0, pos.scrollTop ?? 0)
      } catch (err) {
        setError(err instanceof Error ? err.message : i18n.t('reader.txtReadFailed'))
      } finally {
        setLoading(false)
      }
    }
    void init()
  }, [book.file_path, bootstrap, loadProgress, loadToc])

  useEffect(() => {
    if (loading || segments.length === 0) return
    syncLocation()
  }, [chapters, loading, segments.length, syncLocation])

  useEffect(
    () => () => {
      tocRequestRef.current += 1
    },
    [],
  )

  useEffect(() => {
    if (!pendingSearchScrollRef.current || loading) return
    const mark = scrollRef.current?.querySelector('mark[data-search-hit]')
    if (mark) {
      mark.scrollIntoView({ block: 'center' })
      pendingSearchScrollRef.current = false
    }
  }, [highlightQuery, loading, segments])

  useEffect(() => {
    if (!loading && !error && segments.length > 0) {
      onReady?.()
    }
  }, [error, loading, onReady, segments.length])

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || loading || segments.length === 0) return

    if (scrollAdjustRef.current > 0) {
      el.scrollTop = Math.max(0, el.scrollTop - scrollAdjustRef.current)
      scrollAdjustRef.current = 0
    }

    if (pendingScrollRef.current !== null && !restoredRef.current) {
      if (pendingScrollRef.current === 'bottom') {
        el.scrollTop = el.scrollHeight
      } else {
        el.scrollTop = pendingScrollRef.current
      }
      pendingScrollRef.current = null
      restoredRef.current = true
      saveScrollProgress()
    }
  }, [loading, saveScrollProgress, segments])

  useEffect(() => {
    if (loading || !chunked || viewportFilledRef.current || segments.length === 0) {
      return
    }
    const el = scrollRef.current
    if (!el) return

    viewportFilledRef.current = true
    void fillViewport(encoding, chunkBytes, totalBytes, segments).then((filled) => {
      if (filled.length > segments.length) {
        setSegments(filled)
      }
    })
  }, [
    chunked,
    chunkBytes,
    encoding,
    fillViewport,
    loading,
    segments,
    totalBytes,
  ])

  useEffect(() => {
    if (loading || segments.length === 0) return
    const id = requestAnimationFrame(() => {
      saveScrollProgress()
    })
    return () => cancelAnimationFrame(id)
  }, [loading, segments.length, saveScrollProgress])

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el || loading) return

    saveScrollProgress()

    if (!chunked || loadingLock.current) return

    const nearBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight < EDGE_THRESHOLD
    const nearTop = el.scrollTop < EDGE_THRESHOLD

    if (nearBottom) void appendNext()
    if (nearTop) void prependPrev()
  }, [appendNext, chunked, loading, prependPrev, saveScrollProgress])

  const scrollByPage = useCallback(
    (direction: 1 | -1) => {
      const el = scrollRef.current
      if (!el) return
      const step = Math.max(120, Math.floor(el.clientHeight * 0.88))
      el.scrollBy({ top: direction * step, behavior: 'smooth' })
      requestAnimationFrame(() => handleScroll())
    },
    [handleScroll],
  )

  useEffect(() => {
    if (loading || segments.length === 0) return

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        return
      }

      const el = scrollRef.current
      if (!el) return

      if (e.key === 'Home') {
        e.preventDefault()
        el.scrollTo({ top: 0, behavior: 'smooth' })
        requestAnimationFrame(() => handleScroll())
        return
      }
      if (e.key === 'End') {
        e.preventDefault()
        if (chunked) {
          void jumpToEnd()
        } else {
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
          requestAnimationFrame(() => handleScroll())
        }
        return
      }
      if (
        e.key === 'ArrowDown' ||
        e.key === 'PageDown' ||
        e.key === ' '
      ) {
        e.preventDefault()
        scrollByPage(1)
        return
      }
      if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault()
        scrollByPage(-1)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [chunked, handleScroll, jumpToEnd, loading, scrollByPage, segments.length])

  useEffect(() => {
    if (!loading && segments.length > 0) {
      scrollRef.current?.focus({ preventScroll: true })
    }
  }, [loading, segments.length])

  if (loading) {
    return <PageLoading message={t('reader.txtDecoding')} />
  }

  if (error) {
    return (
      <PageError
        title={t('reader.txtCannotRead')}
        message={error}
        detail={book.file_path}
        onRetry={() => void reloadWithEncoding(encoding)}
        onBack={onBack}
      />
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background text-foreground">
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border/50 bg-card/25 px-4 py-1.5">
        <span className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
          {t('common.encoding')}
        </span>
        <div className="flex items-center gap-0.5 rounded-lg bg-muted/50 p-0.5">
          {TXT_ENCODINGS.map((enc) => (
            <button
              key={enc}
              type="button"
              data-testid={`txt-encoding-${enc}`}
              aria-pressed={encoding === enc}
              className={
                encoding === enc
                  ? 'rounded-md bg-card px-2.5 py-1 text-[11px] font-medium text-foreground shadow-xs'
                  : 'rounded-md px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground'
              }
              onClick={() => void reloadWithEncoding(enc)}
            >
              {enc}
            </button>
          ))}
        </div>
        {chunked && totalBytes > chunkBytes && (
          <span className="ml-auto text-[10.5px] text-muted-foreground">
            {t('reader.txtChunked', { size: formatBytes(totalBytes) })}
            {loadingEdge === 'next' && t('reader.txtLoadingNext')}
            {loadingEdge === 'prev' && t('reader.txtLoadingPrev')}
          </span>
        )}
      </div>
      <div
        ref={scrollRef}
        data-testid="txt-scroll"
        className="min-h-0 flex-1 overflow-y-auto bg-background px-6 py-10 text-foreground outline-none sm:px-10"
        tabIndex={0}
        title={t('reader.txtKeysHint')}
        onScroll={handleScroll}
      >
        <pre
          data-testid="txt-content"
          className="mx-auto whitespace-pre-wrap tracking-[0.006em] text-foreground wrap-break-word"
          style={{
            fontSize: `${fontSize}px`,
            lineHeight,
            maxWidth: `${readingWidth}px`,
            fontFamily: readerFontStack(fontFamily),
          }}
        >
          {segments.map((seg) => (
            <span
              key={seg.byteOffset}
              ref={(node) => {
                if (node) segmentRefs.current.set(seg.byteOffset, node)
                else segmentRefs.current.delete(seg.byteOffset)
              }}
            >
              {renderWithHighlights(seg.text, highlightQuery)}
            </span>
          ))}
        </pre>
      </div>
    </div>
  )
},
)
