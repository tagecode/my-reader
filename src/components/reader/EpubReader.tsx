import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { PageLoading } from '@/components/ui/page-state'
import i18n from '@/lib/i18n'
import {
  buildComicReaderStyles,
  buildEpubReaderStyles,
  type ReaderTheme,
} from '@/lib/epub-reader-styles'
import { getReaderTypography, type ReaderTypography } from '@/lib/reader-typography'
import { useReadingProgress } from '@/hooks/useReadingProgress'
import { useAppStore } from '@/stores/app-store'
import type { Book } from '@/types/electron'
import type {
  BookmarkPosition,
  ReaderNavigationHandle,
  ReaderSearchHit,
  ReaderSearchOptions,
  TocItem,
} from '@/types/reader-navigation'

/** 大于此体积（字节）的 EPUB 显示「大文件解析」提示 */
const EPUB_LARGE_FILE_BYTES = 4 * 1024 * 1024

/** 加载超过此时间后显示「请耐心等待」提示 */
const EPUB_SLOW_HINT_MS = 4000

interface FoliateRenderer {
  remove?: () => void
  setAttribute?: (name: string, value: string) => void
  setStyles?: (styles: string) => void
  getContents?: () => Array<{
    overlayer?: { element?: SVGElement }
  }>
}

interface FoliateViewElement extends HTMLElement {
  open: (target: string | unknown) => Promise<void>
  init: (opts: { lastLocation?: unknown; showTextStart?: boolean }) => Promise<void>
  goTo: (target: unknown) => Promise<void>
  next: (distance?: number) => Promise<void>
  prev: (distance?: number) => Promise<void>
  book?: {
    toc?: TocItem[]
    metadata?: { title?: string }
    rendition?: { layout?: string; spread?: string }
  }
  renderer?: FoliateRenderer
  search?: (opts: { query: string }) => AsyncGenerator<
    | { progress?: number }
    | {
        index?: number
        label?: string
        subitems?: {
          cfi: string
          excerpt: string | { pre: string; match: string; post: string }
        }[]
      }
    | 'done'
  >
  clearSearch?: () => void
  addEventListener: HTMLElement['addEventListener']
}

const SEARCH_OVERLAY_STYLE = `
  g[stroke='red'] rect {
    fill: color-mix(in oklab, var(--color-primary) 8%, transparent);
    stroke: var(--color-primary);
    stroke-width: 1.25px;
  }
`

/** foliate 把搜索高亮画在 closed shadow root 里，只能把样式注入它的 SVG。 */
function styleSearchOverlay(view: FoliateViewElement | null) {
  const contents = view?.renderer?.getContents?.() ?? []
  for (const content of contents) {
    const svg = content.overlayer?.element
    if (!svg || svg.querySelector('style[data-reader-search]')) continue
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style')
    style.setAttribute('data-reader-search', '')
    style.textContent = SEARCH_OVERLAY_STYLE
    svg.append(style)
  }
}

function applyEpubTheme(
  view: FoliateViewElement | null,
  theme?: ReaderTheme,
  typography?: ReaderTypography,
  comic = false,
) {
  const settings = useAppStore.getState().settings
  const resolved = theme ?? ((settings.theme ?? 'light') as ReaderTheme)
  const resolvedTypography = typography ?? getReaderTypography(settings)
  view?.renderer?.setStyles?.(
    comic
      ? buildComicReaderStyles()
      : buildEpubReaderStyles(resolved, resolvedTypography),
  )
}

interface EpubReaderProps {
  book: Book
  fileUrl: string
  fontSize: number
  readingWidth: number
  onProgress: (percent: number) => void
  onLocationLabel: (label: string) => void
  onTocReady?: (toc: TocItem[]) => void
  onOpenError?: (message: string) => void
  onReady?: () => void
}

export const EpubReader = forwardRef<ReaderNavigationHandle, EpubReaderProps>(
  function EpubReader(
    {
      book,
      fileUrl,
      fontSize,
      readingWidth,
      onProgress,
      onLocationLabel,
      onTocReady,
      onOpenError,
      onReady,
    },
    ref,
  ) {
    const { t } = useTranslation()
    const theme = (useAppStore((s) => s.settings.theme) ?? 'light') as ReaderTheme
    const fontFamily = useAppStore((s) => s.settings.fontFamily)
    const lineHeight = useAppStore((s) => s.settings.lineHeight)
    const paragraphSpacing = useAppStore((s) => s.settings.paragraphSpacing)
    const hostRef = useRef<HTMLDivElement>(null)
    const viewRef = useRef<FoliateViewElement | null>(null)
    const lastLocationRef = useRef<{
      cfi?: string
      fraction?: number
      label?: string
    }>({})
    const [viewReady, setViewReady] = useState(false)
    const [loading, setLoading] = useState(true)
    const [loadingHint, setLoadingHint] = useState<string | undefined>()

    const onProgressRef = useRef(onProgress)
    const onLocationLabelRef = useRef(onLocationLabel)
    const onTocReadyRef = useRef(onTocReady)
    const onOpenErrorRef = useRef(onOpenError)
    const onReadyRef = useRef(onReady)

    onProgressRef.current = onProgress
    onLocationLabelRef.current = onLocationLabel
    onTocReadyRef.current = onTocReady
    onOpenErrorRef.current = onOpenError
    onReadyRef.current = onReady

    const { loadProgress, saveProgress } = useReadingProgress(book.id)
    const saveProgressRef = useRef(saveProgress)
    saveProgressRef.current = saveProgress

    const isLargeEpub = book.file_size >= EPUB_LARGE_FILE_BYTES

    useEffect(() => {
      if (!loading) {
        setLoadingHint(undefined)
        return
      }

      if (isLargeEpub) {
        setLoadingHint(t('reader.epubLoadingLarge'))
      } else {
        setLoadingHint(undefined)
      }

      const timer = window.setTimeout(() => {
        setLoadingHint(t('reader.epubLoadingSlow'))
      }, EPUB_SLOW_HINT_MS)

      return () => window.clearTimeout(timer)
    }, [isLargeEpub, loading, t])

    useImperativeHandle(
      ref,
      () => ({
        getBookmarkSnapshot: (): BookmarkPosition | null => {
          if (!viewReady) return null
          const loc = lastLocationRef.current
          return {
            format: 'epub',
            cfi: loc.cfi,
            fraction: loc.fraction,
            label: loc.label,
          }
        },
        goToBookmark: async (position: BookmarkPosition) => {
          const view = viewRef.current
          if (!view) return
          if (position.cfi) await view.goTo(position.cfi)
          else if (typeof position.fraction === 'number') {
            await view.goTo({ fraction: position.fraction })
          } else if (position.href) await view.goTo(position.href)
        },
        search: async (query: string, options: ReaderSearchOptions) => {
          const view = viewRef.current
          if (!view?.search) {
            throw new Error(i18n.t('reader.searchNotReady'))
          }

          const normalized = query.trim()
          if (!normalized) return

          view.clearSearch?.()
          const hits: ReaderSearchHit[] = []
          const limit = 200

          for await (const item of view.search({ query: normalized })) {
            if (options.signal.aborted) return
            if (item === 'done' || !('subitems' in item) || !item.subitems) {
              continue
            }

            const batch: ReaderSearchHit[] = []
            for (const subitem of item.subitems) {
              const excerpt =
                typeof subitem.excerpt === 'string'
                  ? subitem.excerpt
                  : `${subitem.excerpt.pre}${subitem.excerpt.match}${subitem.excerpt.post}`
              batch.push({
                id: subitem.cfi,
                label: item.label || book.title,
                excerpt: excerpt.replace(/\s+/g, ' ').trim(),
                position: {
                  format: 'epub',
                  cfi: subitem.cfi,
                  label: item.label,
                },
              })
            }

            if (batch.length > 0) {
              const remaining = limit - hits.length
              const accepted = batch.slice(0, remaining)
              hits.push(...accepted)
              styleSearchOverlay(view)
              options.onHits(accepted)
            }
            if (hits.length >= limit) break
          }
        },
        goToSearchHit: async (hit: ReaderSearchHit) => {
          const view = viewRef.current
          if (!view) return
          if (hit.position.cfi) await view.goTo(hit.position.cfi)
          else if (typeof hit.position.fraction === 'number') {
            await view.goTo({ fraction: hit.position.fraction })
          }
          styleSearchOverlay(view)
        },
        clearSearch: () => {
          viewRef.current?.clearSearch?.()
        },
      }),
      [book.title, viewReady],
    )

    useEffect(() => {
      let view: FoliateViewElement | null = null
      let cancelled = false

      const setup = async () => {
        try {
          setLoading(true)
          setViewReady(false)
          await import('foliate-js/view.js')
          if (cancelled) return
          if (!hostRef.current) {
            throw new Error('EPUB reader container not mounted')
          }

          hostRef.current.replaceChildren()

          view = document.createElement('foliate-view') as FoliateViewElement
          view.style.flex = '1'
          view.style.minHeight = '0'
          view.style.width = '100%'
          view.style.height = '100%'
          viewRef.current = view
          hostRef.current.appendChild(view)

          await view.open(fileUrl)
          if (cancelled) return

          if (book.format === 'cbz') {
            const comic = view.book as {
              rendition?: { layout?: string; spread?: string }
            } | null
            if (comic?.rendition) comic.rendition.spread = 'none'
            view.renderer?.remove?.()
            await view.open(view.book)
            if (cancelled) return
            view.renderer?.setAttribute?.('zoom', 'fit-page')
          }

          const saved = await loadProgress()
          if (cancelled) return

          let lastLocation: unknown
          if (saved?.position) {
            try {
              const pos = JSON.parse(saved.position) as {
                cfi?: string
                fraction?: number
              }
              if (pos.cfi) lastLocation = pos.cfi
              else if (typeof pos.fraction === 'number') {
                lastLocation = { fraction: pos.fraction }
              }
            } catch {
              /* ignore */
            }
          }
          await view.init({ lastLocation, showTextStart: !lastLocation })
          if (cancelled) return

          applyEpubTheme(view, undefined, undefined, book.format === 'cbz')

          const toc = (view.book?.toc ?? []).map((item, index) =>
            book.format === 'cbz'
              ? {
                  ...item,
                  label: i18n.t('reader.searchPage', { page: index + 1 }),
                }
              : item,
          )
          onTocReadyRef.current?.(toc)
          const initialComicIndex =
            book.format === 'cbz' && toc.length > 0
              ? Math.min(
                  toc.length - 1,
                  Math.max(
                    0,
                    Math.round(
                      ((saved?.progress_percent ?? 0) / 100) *
                        (toc.length - 1),
                    ),
                  ),
                )
              : -1
          onLocationLabelRef.current(
            book.format === 'cbz'
              ? (toc[initialComicIndex]?.label ?? book.title)
              : (view.book?.metadata?.title ?? book.title),
          )

          if (typeof saved?.progress_percent === 'number') {
            onProgressRef.current(saved.progress_percent)
          }

          view.addEventListener('relocate', ((e: CustomEvent) => {
            const detail = e.detail as {
              fraction?: number
              cfi?: string
              tocItem?: { label?: string; href?: string }
            }
            const fraction = detail.fraction ?? 0
            lastLocationRef.current = {
              cfi: detail.cfi,
              fraction,
              label: detail.tocItem?.label,
            }
            onProgressRef.current(fraction * 100)
            if (book.format === 'cbz') {
              const page = toc.find(
                (item) => item.href === detail.tocItem?.href,
              )
              if (page) onLocationLabelRef.current(page.label)
            } else if (detail.tocItem?.label) {
              onLocationLabelRef.current(detail.tocItem.label)
            }
            saveProgressRef.current({
              position: { cfi: detail.cfi, fraction },
              progressPercent: fraction * 100,
            })
          }) as EventListener)

          setViewReady(true)
          setLoading(false)
          onReadyRef.current?.()
        } catch (err) {
          if (cancelled) return
          setLoading(false)
          const msg =
            err instanceof Error
              ? err.message
              : i18n.t('reader.epubParseFailed')
          onOpenErrorRef.current?.(msg)
        }
      }

      const host = hostRef.current
      void setup()

      return () => {
        cancelled = true
        setViewReady(false)
        view?.remove()
        viewRef.current = null
        host?.replaceChildren()
      }
    }, [book.id, book.title, book.format, fileUrl, loadProgress])

    useEffect(() => {
      if (!viewReady) return

      const onKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement
        if (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable
        ) {
          return
        }

        const v = viewRef.current
        if (!v) return

        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
          e.preventDefault()
          void v.prev()
          return
        }
        if (
          e.key === 'ArrowRight' ||
          e.key === 'ArrowDown' ||
          e.key === 'PageDown' ||
          e.key === ' '
        ) {
          e.preventDefault()
          void v.next()
        }
      }

      window.addEventListener('keydown', onKeyDown)
      return () => window.removeEventListener('keydown', onKeyDown)
    }, [viewReady])

    useEffect(() => {
      if (!viewReady) return
      applyEpubTheme(
        viewRef.current,
        theme,
        getReaderTypography(
          useAppStore.getState().settings,
        ),
        book.format === 'cbz',
      )
    }, [theme, viewReady, fontFamily, lineHeight, paragraphSpacing, book.format])

    useEffect(() => {
      const root = hostRef.current
      if (!root) return
      root.style.setProperty('--reader-font-size', `${fontSize}px`)
      root.style.setProperty('--reader-max-width', `${readingWidth}px`)
    }, [fontSize, readingWidth, loading])

    return (
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        {loading && (
          <div
            data-testid="epub-loading"
            className="absolute inset-0 z-10 flex items-center justify-center bg-background"
          >
            <PageLoading message={t('reader.epubLoading')} hint={loadingHint} />
          </div>
        )}
        <div
          data-testid="epub-host"
          ref={hostRef}
          className="reader-host flex min-h-0 min-w-0 flex-1 [&_foliate-view]:size-full"
          style={{ fontSize: `${fontSize}px` }}
          tabIndex={loading ? -1 : 0}
          title={t('reader.epubKeysHint')}
        />
      </div>
    )
  },
)
