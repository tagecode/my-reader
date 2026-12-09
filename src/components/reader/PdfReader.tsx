import * as pdfjs from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  Loader2Icon,
  MaximizeIcon,
  MoveHorizontalIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from 'lucide-react'
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageError } from '@/components/ui/page-state'
import { useReadingProgress } from '@/hooks/useReadingProgress'
import { getPdfjsDocumentOptions } from '@/lib/pdfjsConfig'
import { ensurePdfjsChineseFonts } from '@/lib/pdfjsFonts'
import type { Book } from '@/types/electron'
import type {
  BookmarkPosition,
  ReaderNavigationHandle,
  ReaderSearchHit,
  ReaderSearchOptions,
  TocItem,
} from '@/types/reader-navigation'

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

interface PdfOutlineItem {
  title: string
  dest: string | unknown[] | null
  items?: PdfOutlineItem[]
}

async function resolveOutlinePage(
  pdf: pdfjs.PDFDocumentProxy,
  dest: string | unknown[] | null,
): Promise<number | null> {
  let target = dest
  if (typeof target === 'string') {
    try {
      target = await pdf.getDestination(target)
    } catch {
      return null
    }
  }
  if (!Array.isArray(target) || target.length === 0) return null
  const ref = target[0]
  if (typeof ref === 'number') return ref + 1
  if (ref && typeof ref === 'object') {
    try {
      const index = await pdf.getPageIndex(
        ref as Parameters<typeof pdf.getPageIndex>[0],
      )
      return index + 1
    } catch {
      return null
    }
  }
  return null
}

async function outlineToToc(pdf: pdfjs.PDFDocumentProxy): Promise<TocItem[]> {
  const outline = (await pdf.getOutline()) as PdfOutlineItem[] | null
  if (!outline) return []
  const build = async (
    items: PdfOutlineItem[],
  ): Promise<TocItem[]> => {
    const result: TocItem[] = []
    for (const item of items) {
      const page = await resolveOutlinePage(pdf, item.dest)
      const children = item.items?.length ? await build(item.items) : undefined
      if (page) {
        result.push({
          label: item.title?.trim() || `Page ${page}`,
          href: `pdf:${page}`,
          page,
          subitems: children,
        })
      } else if (children?.length) {
        result.push(...children)
      }
    }
    return result
  }
  return build(outline)
}

function excerptAt(text: string, index: number, length: number): string {
  const before = text.slice(Math.max(0, index - 56), index)
  const after = text.slice(index + length, index + length + 120)
  return `${index > 56 ? '…' : ''}${before}${text.slice(
    index,
    index + length,
  )}${after}${index + length + 120 < text.length ? '…' : ''}`
    .replace(/\s+/g, ' ')
    .trim()
}

interface PdfReaderProps {
  book: Book
  onProgress: (percent: number) => void
  onLocationLabel: (label: string) => void
  onBack?: () => void
  onReady?: () => void
  onTocReady?: (toc: TocItem[]) => void
}

export const PdfReader = forwardRef<ReaderNavigationHandle, PdfReaderProps>(
  function PdfReader(
    {
      book,
      onProgress,
      onLocationLabel,
      onBack,
      onReady,
      onTocReady,
    },
    ref,
  ) {
  const { t } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const pdfRef = useRef<pdfjs.PDFDocumentProxy | null>(null)
  const scaleRef = useRef(1.2)
  const prevScaleRef = useRef(1.2)
  const isReadyRef = useRef(false)
  const rerenderingRef = useRef(false)
  const renderGenRef = useRef(0)
  const paintingRef = useRef(new Set<number>())
  const scaleDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const startPageRef = useRef(1)
  const restoreScrollRef = useRef<number | null>(null)
  const initialMountedRef = useRef(false)
  const pageInputRef = useRef<HTMLInputElement>(null)
  const jumpSeqRef = useRef(0)
  const pendingJumpPageRef = useRef<number | null>(null)
  const pdfTextCacheRef = useRef<Map<number, string>>(new Map())

  const [numPages, setNumPages] = useState(0)
  const [scale, setScale] = useState(1.2)
  const [fitMode, setFitMode] = useState<'custom' | 'width' | 'page'>('custom')
  const [pageInput, setPageInput] = useState('1')
  const [docLoading, setDocLoading] = useState(true)
  const [docReady, setDocReady] = useState(false)
  const [rerendering, setRerendering] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { loadProgress, saveProgress } = useReadingProgress(book.id)

  const getPageText = useCallback(async (pageNum: number): Promise<string> => {
    const cached = pdfTextCacheRef.current.get(pageNum)
    if (cached !== undefined) return cached

    const pdf = pdfRef.current
    if (!pdf) return ''
    try {
      const page = await pdf.getPage(pageNum)
      const content = await page.getTextContent()
      let text = ''
      for (const item of content.items) {
        if (!('str' in item)) continue
        text += item.str
        text += item.hasEOL ? '\n' : ' '
      }
      const normalized = text
        .replace(
          /([\u3400-\u9fff\u3040-\u30ff\uf900-\ufaff])\s+(?=[\u3400-\u9fff\u3040-\u30ff\uf900-\ufaff])/g,
          '$1',
        )
        .replace(/[ \t]+/g, ' ')
        .trim()
      pdfTextCacheRef.current.set(pageNum, normalized)
      return normalized
    } catch {
      return ''
    }
  }, [])

  useEffect(() => {
    if (docReady) onReady?.()
  }, [docReady, onReady])

  useEffect(() => {
    scaleRef.current = scale
  }, [scale])

  const paintPage = useCallback(
    async (pageNum: number, targetScale: number, generation: number) => {
      const pdf = pdfRef.current
      if (!pdf || generation !== renderGenRef.current) return null

      try {
        const page = await pdf.getPage(pageNum)
        if (generation !== renderGenRef.current) return null

        const viewport = page.getViewport({ scale: targetScale })
        const pixelRatio = window.devicePixelRatio || 1
        const renderViewport = page.getViewport({
          scale: targetScale * pixelRatio,
        })
        const canvas = document.createElement('canvas')
        canvas.dataset.page = String(pageNum)
        canvas.className =
          'mx-auto mb-5 max-w-full rounded-[2px] bg-white shadow-[0_2px_18px_rgba(60,40,30,0.14)]'
        const ctx = canvas.getContext('2d')
        if (!ctx) return null

        canvas.width = renderViewport.width
        canvas.height = renderViewport.height
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`

        const task = page.render({
          canvasContext: ctx,
          viewport: renderViewport,
          canvas,
        })
        await task.promise
        if (generation !== renderGenRef.current) return null
        return canvas
      } catch (err) {
        console.error(`PDF page ${pageNum} render failed`, err)
        return null
      }
    },
    [],
  )

  const mountPage = useCallback(
    async (pageNum: number, replace = false) => {
      if (pageNum < 1) return
      const pdf = pdfRef.current
      const container = containerRef.current
      if (!pdf || !container || pageNum > pdf.numPages) return
      if (paintingRef.current.has(pageNum) && !replace) return

      paintingRef.current.add(pageNum)
      const generation = renderGenRef.current

      try {
        let wrapper = container.querySelector(
          `[data-page-wrapper="${pageNum}"]`,
        ) as HTMLDivElement | null

        if (!wrapper) {
          wrapper = document.createElement('div')
          wrapper.className = 'flex justify-center px-2'
          wrapper.dataset.pageWrapper = String(pageNum)
          const wrappers = Array.from(
            container.querySelectorAll('[data-page-wrapper]'),
          ) as HTMLElement[]
          const insertBefore = wrappers.find(
            (w) => Number(w.dataset.pageWrapper) > pageNum,
          )
          if (insertBefore) {
            container.insertBefore(wrapper, insertBefore)
          } else {
            container.appendChild(wrapper)
          }
        } else if (replace) {
          wrapper.replaceChildren()
        } else if (wrapper.childElementCount > 0) {
          return
        }

        const canvas = await paintPage(pageNum, scaleRef.current, generation)
        if (!canvas || generation !== renderGenRef.current) return

        wrapper.replaceChildren()
        if (canvas.width === 0 || canvas.height === 0) {
          wrapper.textContent = t('reader.pdfPageRenderFailed', { page: pageNum })
          wrapper.className =
            'flex min-h-32 items-center justify-center px-2 text-sm text-muted-foreground'
        } else {
          wrapper.appendChild(canvas)
        }
      } finally {
        paintingRef.current.delete(pageNum)
      }
    },
    [paintPage, t],
  )

  const getMountedPageNumbers = useCallback((): number[] => {
    const container = containerRef.current
    if (!container) return []
    return Array.from(container.querySelectorAll('[data-page-wrapper]'))
      .map((el) => Number((el as HTMLElement).dataset.pageWrapper))
      .filter((n) => n > 0)
  }, [])

  const getCurrentPage = useCallback(() => {
    const container = containerRef.current
    if (!container || numPages === 0) return 1

    // 优先按页面实际位置判断：按滚动比例估算在页间位置会偏差一页
    const pages = getMountedPageNumbers()
    if (pages.length > 0) {
      const containerRect = container.getBoundingClientRect()
      const centerY = containerRect.top + container.clientHeight / 2
      let bestPage = pages[0]!
      let bestDist = Infinity

      for (const page of pages) {
        const wrapper = container.querySelector(
          `[data-page-wrapper="${page}"]`,
        ) as HTMLElement | null
        if (!wrapper) continue
        const rect = wrapper.getBoundingClientRect()
        const pageCenter = rect.top + rect.height / 2
        const dist = Math.abs(pageCenter - centerY)
        if (dist < bestDist) {
          bestDist = dist
          bestPage = page
        }
      }
      return bestPage
    }

    const maxScroll = container.scrollHeight - container.clientHeight
    if (maxScroll > 0) {
      const ratio = container.scrollTop / maxScroll
      return Math.min(numPages, Math.max(1, Math.round(ratio * numPages) || 1))
    }

    return 1
  }, [numPages, getMountedPageNumbers])

  const updateProgressFromScrollRef = useRef<(() => void) | null>(null)

  const updateProgressFromScroll = useCallback(() => {
    const container = containerRef.current
    const pdf = pdfRef.current
    if (!container || !pdf || numPages === 0) return

    const scrollTop = container.scrollTop
    const currentPage = getCurrentPage()
    const percent = (currentPage / numPages) * 100

    onLocationLabel(
      t('reader.pdfPageLabel', { current: currentPage, total: numPages }),
    )
    onProgress(percent)
    // 用户正在输入页码时不要被滚动事件覆盖
    if (document.activeElement !== pageInputRef.current) {
      setPageInput(String(currentPage))
    }
    saveProgress({
      position: { page: currentPage, scrollTop, scale: scaleRef.current },
      progressPercent: percent,
    })
  }, [getCurrentPage, numPages, onLocationLabel, onProgress, saveProgress, t])

  useEffect(() => {
    updateProgressFromScrollRef.current = updateProgressFromScroll
  }, [updateProgressFromScroll])

  const rerenderAtCurrentScale = useCallback(async () => {
    const container = containerRef.current
    if (!container || rerenderingRef.current) return

    const pages = getMountedPageNumbers()
    if (pages.length === 0) return

    rerenderingRef.current = true
    renderGenRef.current += 1
    setRerendering(true)

    const maxScroll = container.scrollHeight - container.clientHeight
    const scrollRatio = maxScroll > 0 ? container.scrollTop / maxScroll : 0
    // 若重渲染期间用户跳了页，收尾时不能再把滚动位置还原到旧比例
    const jumpSeq = jumpSeqRef.current

    for (const p of pages) {
      await mountPage(p, true)
    }

    requestAnimationFrame(() => {
      const newMax = container.scrollHeight - container.clientHeight
      if (jumpSeq === jumpSeqRef.current) {
        container.scrollTop = scrollRatio * newMax
      } else {
        // 重渲染改变了页高：按跳页目标重新对齐，否则会停在页间
        const target = pendingJumpPageRef.current
        const wrapper = target
          ? container.querySelector<HTMLElement>(
              `[data-page-wrapper="${target}"]`,
            )
          : null
        if (target && target === pendingJumpPageRef.current && wrapper) {
          container.scrollTop +=
            wrapper.getBoundingClientRect().top -
            container.getBoundingClientRect().top
          pendingJumpPageRef.current = null
        }
      }
      updateProgressFromScrollRef.current?.()
      rerenderingRef.current = false
      setRerendering(false)
    })
  }, [getMountedPageNumbers, mountPage])

  useEffect(() => {
    let cancelled = false
    isReadyRef.current = false
    initialMountedRef.current = false
    renderGenRef.current += 1

    const load = async () => {
      setDocLoading(true)
      setDocReady(false)
      setError(null)
      pdfTextCacheRef.current.clear()
      try {
        if (!window.electronAPI?.toFileUrl) {
          throw new Error(i18n.t('reader.pdfReadFailed'))
        }

        const fileUrl = await window.electronAPI.toFileUrl(book.file_path)
        if (cancelled) return
        if (!fileUrl) {
          throw new Error(i18n.t('reader.pdfReadFailed'))
        }

        await ensurePdfjsChineseFonts()

        const task = pdfjs.getDocument(
          getPdfjsDocumentOptions({ kind: 'url', url: fileUrl }),
        )
        const pdf = await task.promise
        if (cancelled) return

        pdfRef.current = pdf
        setNumPages(pdf.numPages)
        onLocationLabel(t('reader.pdfTotalPages', { count: pdf.numPages }))
        void outlineToToc(pdf)
          .then((items) => {
            if (!cancelled) onTocReady?.(items)
          })
          .catch(() => onTocReady?.([]))

        if (pdf.numPages === 0) {
          throw new Error(i18n.t('reader.pdfNoPages'))
        }

        const saved = await loadProgress()
        let startPage = 1
        restoreScrollRef.current = null
        if (saved?.position) {
          try {
            const pos = JSON.parse(saved.position) as {
              page?: number
              scrollTop?: number
              scale?: number
            }
            if (pos.page) startPage = Math.min(pdf.numPages, Math.max(1, pos.page))
            if (typeof pos.scrollTop === 'number') {
              restoreScrollRef.current = pos.scrollTop
            }
            if (
              typeof pos.scale === 'number' &&
              pos.scale >= 0.6 &&
              pos.scale <= 2.5
            ) {
              scaleRef.current = pos.scale
              prevScaleRef.current = pos.scale
              setScale(pos.scale)
            }
          } catch {
            /* ignore */
          }
        }
        startPageRef.current = startPage

        if (!cancelled) setDocReady(true)
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error ? err.message : i18n.t('reader.pdfLoadFailed')
          setError(msg)
          console.error('PDF load error', err)
        }
      } finally {
        if (!cancelled) setDocLoading(false)
      }
    }

    const painting = paintingRef.current

    void load()
    return () => {
      cancelled = true
      isReadyRef.current = false
      initialMountedRef.current = false
      setDocReady(false)
      renderGenRef.current += 1
      painting.clear()
      pdfRef.current?.destroy()
      pdfRef.current = null
    }
  }, [book.file_path, book.id, loadProgress, onLocationLabel, onTocReady, t])

  /** 文档解析完成后，在滚动容器已挂载到 DOM 再绘制页面 */
  useEffect(() => {
    if (!docReady || error || initialMountedRef.current) return

    const mountInitial = async () => {
      const container = containerRef.current
      const pdf = pdfRef.current
      if (!container || !pdf) return

      initialMountedRef.current = true
      container.innerHTML = ''

      const start = startPageRef.current
      for (
        let p = Math.max(1, start - 1);
        p <= Math.min(pdf.numPages, start + 2);
        p++
      ) {
        await mountPage(p)
      }

      if (!container.querySelector('[data-page-wrapper] canvas')) {
        await mountPage(start, true)
      }

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const scrollTop = restoreScrollRef.current
          // 从第 1 页之外恢复时，scrollTop 为 0 通常意味着上次跳页后尚未
          // 记录滚动位置；此时应以页码为准，避免重新打开后停在上一页。
          if (typeof scrollTop === 'number' && (scrollTop > 0 || start <= 1)) {
            container.scrollTop = scrollTop
          } else if (start > 1) {
            container
              .querySelector(`[data-page-wrapper="${start}"]`)
              ?.scrollIntoView({ block: 'start' })
          } else {
            container.scrollTop = 0
          }
          updateProgressFromScrollRef.current?.()
          isReadyRef.current = true
          container.focus({ preventScroll: true })
        })
      })
    }

    void mountInitial()
  }, [docReady, error, mountPage])

  useEffect(() => {
    if (!isReadyRef.current || docLoading || numPages === 0) return
    if (prevScaleRef.current === scale) return

    prevScaleRef.current = scale
    if (scaleDebounceRef.current) clearTimeout(scaleDebounceRef.current)
    scaleDebounceRef.current = setTimeout(() => {
      void rerenderAtCurrentScale()
    }, 200)

    return () => {
      if (scaleDebounceRef.current) clearTimeout(scaleDebounceRef.current)
    }
  }, [scale, docLoading, numPages, rerenderAtCurrentScale])

  useEffect(() => {
    const container = containerRef.current
    if (!container || numPages === 0 || docLoading || !docReady) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (rerenderingRef.current) return
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const page = Number(
            (entry.target as HTMLElement).dataset.pageWrapper,
          )
          if (page > 0) {
            void mountPage(page + 1)
            void mountPage(page - 1)
          }
        }
      },
      { root: container, rootMargin: '200px' },
    )

    const observeWrappers = () => {
      if (rerenderingRef.current) return
      container
        .querySelectorAll('[data-page-wrapper]')
        .forEach((w) => observer.observe(w))
    }

    observeWrappers()
    const mo = new MutationObserver(() => {
      if (!rerenderingRef.current) observeWrappers()
    })
    mo.observe(container, { childList: true })

    return () => {
      observer.disconnect()
      mo.disconnect()
    }
  }, [docLoading, docReady, numPages, mountPage])

  const changeScale = (next: number) => {
    setFitMode('custom')
    setScale(Math.min(2.5, Math.max(0.6, next)))
  }

  const applyFit = useCallback(
    async (mode: 'width' | 'page') => {
      const pdf = pdfRef.current
      const container = containerRef.current
      if (!pdf || !container) return
      const pageNumber = Math.min(
        numPages || 1,
        Math.max(1, getCurrentPage()),
      )
      try {
        const page = await pdf.getPage(pageNumber)
        const base = page.getViewport({ scale: 1 })
        const widthScale = (container.clientWidth - 64) / base.width
        const pageScale = Math.min(
          widthScale,
          (container.clientHeight - 64) / base.height,
        )
        const next = Math.min(2.5, Math.max(0.6, mode === 'width' ? widthScale : pageScale))
        setFitMode(mode)
        setScale(Math.round(next * 100) / 100)
      } catch {
        /* keep the current scale */
      }
    },
    [getCurrentPage, numPages],
  )

  useEffect(() => {
    if (fitMode === 'custom') return
    const onResize = () => {
      window.clearTimeout(scaleDebounceRef.current ?? undefined)
      scaleDebounceRef.current = setTimeout(() => {
        void applyFit(fitMode)
      }, 160)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [applyFit, fitMode])

  const goToPage = useCallback(
    async (target: number) => {
      const page = Math.min(numPages, Math.max(1, target))
      jumpSeqRef.current += 1
      pendingJumpPageRef.current = page
      await mountPage(page)
      if (page > 1) await mountPage(page - 1)
      if (page < numPages) await mountPage(page + 1)

      const container = containerRef.current
      const wrapper = container?.querySelector<HTMLElement>(
        `[data-page-wrapper="${page}"]`,
      )
      if (container && wrapper) {
        // 直接设置 scrollTop：smooth 动画会被缩放重渲染打断，导致跳到错误页
        const top =
          wrapper.getBoundingClientRect().top -
          container.getBoundingClientRect().top +
          container.scrollTop
        container.scrollTop = Math.max(0, top)
      }

      setPageInput(String(page))
      // 重渲染可能改变页高，下一帧按最新布局再校正一次滚动位置
      requestAnimationFrame(() => {
        const c = containerRef.current
        const w = c?.querySelector<HTMLElement>(`[data-page-wrapper="${page}"]`)
        if (c && w) {
          c.scrollTop += w.getBoundingClientRect().top - c.getBoundingClientRect().top
        }
        updateProgressFromScroll()
      })
      // 兜底清理：跳页后 1.5s 内的重渲染才会重新对齐
      setTimeout(() => {
        if (pendingJumpPageRef.current === page) {
          pendingJumpPageRef.current = null
        }
      }, 1500)
    },
    [numPages, mountPage, updateProgressFromScroll],
  )

  const jumpToPage = () => {
    void goToPage(Number(pageInput) || 1)
  }

  useImperativeHandle(
    ref,
    () => ({
      getBookmarkSnapshot: (): BookmarkPosition | null => {
        const container = containerRef.current
        if (!container || numPages === 0) return null
        const currentPage = getCurrentPage()
        return {
          format: 'pdf',
          page: currentPage,
          scrollTop: container.scrollTop,
          scale: scaleRef.current,
          label: t('reader.pdfPageLabel', {
            current: currentPage,
            total: numPages,
          }),
        }
      },
      search: async (query: string, options: ReaderSearchOptions) => {
        const pdf = pdfRef.current
        const normalized = query.trim()
        if (!pdf || !normalized) {
          if (!pdf) throw new Error(t('reader.searchNotReady'))
          return
        }

        const matcher = new RegExp(escapeRegExp(normalized), 'gi')
        const limit = 200
        let count = 0

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
          if (options.signal.aborted || count >= limit) return
          const text = await getPageText(pageNum)
          if (!text) continue

          matcher.lastIndex = 0
          const batch: ReaderSearchHit[] = []
          const remaining = limit - count
          let match: RegExpExecArray | null
          while (batch.length < remaining) {
            match = matcher.exec(text)
            if (!match) break
            if (match[0].length === 0) {
              matcher.lastIndex += 1
              continue
            }
            batch.push({
              id: `${pageNum}:${match.index}:${match[0]}`,
              label: t('reader.searchPage', { page: pageNum }),
              excerpt: excerptAt(text, match.index, match[0].length),
              position: { format: 'pdf', page: pageNum, scrollTop: 0 },
            })
          }

          if (batch.length > 0) {
            count += batch.length
            options.onHits(batch)
          }

          // 让出主线程，避免大 PDF 扫描时界面完全卡住
          if (pageNum % 12 === 0) {
            await new Promise((resolve) => setTimeout(resolve, 0))
          }
        }
      },
      goToSearchHit: async (hit: ReaderSearchHit) => {
        if (typeof hit.position.page === 'number') {
          await goToPage(hit.position.page)
        }
      },
      clearSearch: () => {},
      goToBookmark: async (position: BookmarkPosition) => {
        if (
          typeof position.scale === 'number' &&
          position.scale >= 0.6 &&
          position.scale <= 2.5
        ) {
          scaleRef.current = position.scale
          prevScaleRef.current = position.scale
          setScale(position.scale)
        }
        if (typeof position.page === 'number') {
          await goToPage(position.page)
        }
        if (
          typeof position.scrollTop === 'number' &&
          position.scrollTop > 0 &&
          containerRef.current
        ) {
          // goToPage 已把目标页对齐到顶部，这里只叠加页内偏移
          containerRef.current.scrollTop += position.scrollTop
          updateProgressFromScroll()
        }
      },
    }),
    [
      getCurrentPage,
      getPageText,
      goToPage,
      numPages,
      t,
      updateProgressFromScroll,
    ],
  )

  useEffect(() => {
    // 依赖 docReady 而非 isReadyRef：isReadyRef 在 rAF 里才置位，effect 可能先于它执行导致键盘失灵
    if (docLoading || !docReady || numPages === 0) return

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return

      const current = getCurrentPage()

      if (e.key === 'Home') {
        e.preventDefault()
        void goToPage(1)
        return
      }
      if (e.key === 'End') {
        e.preventDefault()
        void goToPage(numPages)
        return
      }
      if (
        e.key === 'PageDown' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowDown' ||
        e.key === ' '
      ) {
        e.preventDefault()
        void goToPage(current + 1)
        return
      }
      if (e.key === 'PageUp' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        void goToPage(current - 1)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [docLoading, docReady, numPages, getCurrentPage, goToPage])

  if (error) {
    return (
      <PageError
        title={t('reader.pdfCannotRead')}
        message={error}
        detail={book.file_path}
        onBack={onBack}
      />
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border/50 bg-card/25 px-4 py-1.5">
        <div className="flex items-center gap-0.5 rounded-lg bg-muted/50 p-0.5">
          <Button
            data-testid="pdf-zoom-out"
            size="icon"
            variant="ghost"
            className="size-7 rounded-md"
            disabled={rerendering}
            aria-label={t('common.zoomOut')}
            title={t('common.zoomOut')}
            onClick={() => changeScale(scale - 0.1)}
          >
            <ZoomOutIcon className="size-4" strokeWidth={1.8} />
          </Button>
          <span
            data-testid="pdf-zoom"
            className="min-w-11 text-center text-[11px] font-medium text-muted-foreground tabular-nums"
          >
            {rerendering ? t('common.rerendering') : `${Math.round(scale * 100)}%`}
          </span>
          <Button
            data-testid="pdf-zoom-in"
            size="icon"
            variant="ghost"
            className="size-7 rounded-md"
            disabled={rerendering}
            aria-label={t('common.zoomIn')}
            title={t('common.zoomIn')}
            onClick={() => changeScale(scale + 0.1)}
          >
            <ZoomInIcon className="size-4" strokeWidth={1.8} />
          </Button>
        </div>

        <span aria-hidden className="h-5 w-px bg-border/70" />

        <div className="flex items-center gap-0.5 rounded-lg bg-muted/50 p-0.5">
          <Button
            data-testid="pdf-fit-width"
            size="icon"
            variant="ghost"
            className={`size-7 rounded-md ${fitMode === 'width' ? 'bg-card text-foreground shadow-xs' : ''}`}
            disabled={docLoading}
            aria-label={t('reader.fitWidth')}
            title={t('reader.fitWidth')}
            aria-pressed={fitMode === 'width'}
            onClick={() => void applyFit('width')}
          >
            <MoveHorizontalIcon className="size-4" strokeWidth={1.8} />
          </Button>
          <Button
            data-testid="pdf-fit-page"
            size="icon"
            variant="ghost"
            className={`size-7 rounded-md ${fitMode === 'page' ? 'bg-card text-foreground shadow-xs' : ''}`}
            disabled={docLoading}
            aria-label={t('reader.fitPage')}
            title={t('reader.fitPage')}
            aria-pressed={fitMode === 'page'}
            onClick={() => void applyFit('page')}
          >
            <MaximizeIcon className="size-4" strokeWidth={1.8} />
          </Button>
          <Button
            data-testid="pdf-actual-size"
            size="sm"
            variant="ghost"
            className={`h-7 rounded-md px-1.5 text-[10px] ${fitMode === 'custom' && Math.abs(scale - 1) < 0.001 ? 'bg-card text-foreground shadow-xs' : ''}`}
            disabled={docLoading}
            aria-label={t('reader.actualSize')}
            title={t('reader.actualSize')}
            onClick={() => changeScale(1)}
          >
            1:1
          </Button>
        </div>

        <span aria-hidden className="h-5 w-px bg-border/70" />

        <div className="flex items-center gap-1 rounded-lg border border-border/60 bg-card px-1 py-0.5 shadow-xs">
          <Button
            size="icon"
            variant="ghost"
            className="size-7 rounded-md"
            disabled={docLoading || Number(pageInput) <= 1}
            aria-label={t('reader.previousPage')}
            title={t('reader.previousPage')}
            onClick={() => void goToPage(getCurrentPage() - 1)}
          >
            <ChevronLeftIcon className="size-4" strokeWidth={1.8} />
          </Button>
          <Input
            ref={pageInputRef}
            data-testid="pdf-page-input"
            className="h-7 w-11 border-0 bg-transparent px-1 text-center text-xs shadow-none focus-visible:ring-0"
            value={pageInput}
            aria-label={t('common.progress')}
            onChange={(e) => setPageInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && jumpToPage()}
          />
          <span
            data-testid="pdf-page-total"
            className="text-[11px] text-muted-foreground tabular-nums"
          >
            / {numPages}
          </span>
          <Button
            size="icon"
            variant="ghost"
            className="size-7 rounded-md"
            disabled={docLoading || Number(pageInput) >= numPages}
            aria-label={t('reader.nextPage')}
            title={t('reader.nextPage')}
            onClick={() => void goToPage(getCurrentPage() + 1)}
          >
            <ChevronRightIcon className="size-4" strokeWidth={1.8} />
          </Button>
          <Button
            data-testid="pdf-jump"
            size="sm"
            variant="secondary"
            className="h-7 rounded-md px-2.5 text-[11px]"
            onClick={jumpToPage}
          >
            {t('common.jump')}
          </Button>
        </div>

        <span className="ml-auto hidden text-[10.5px] text-muted-foreground lg:block">
          {t('reader.pdfKeysHint')}
        </span>
      </div>
      <div
        ref={containerRef}
        data-testid="pdf-scroll"
        className="relative min-h-0 flex-1 overflow-y-auto bg-muted/25 py-6 outline-none"
        tabIndex={0}
        title={t('reader.pdfKeysHintFull')}
        onScroll={updateProgressFromScroll}
        onWheel={(e) => {
          if (!e.ctrlKey && !e.metaKey) return
          e.preventDefault()
          changeScale(scale + (e.deltaY > 0 ? -0.1 : 0.1))
        }}
      >
        {docLoading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/85 text-[13px] text-muted-foreground backdrop-blur-sm">
            <Loader2Icon className="size-6 animate-spin text-primary" />
            {t('reader.pdfLoading')}
          </div>
        )}
      </div>
    </div>
  )
},
)
