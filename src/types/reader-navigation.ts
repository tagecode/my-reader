import type { Book } from '@/types/electron'

type BookFormat = Book['format']

/** 书签/跳转用的格式相关位置快照 */
export interface BookmarkPosition {
  format: BookFormat
  label?: string
  cfi?: string
  fraction?: number
  href?: string
  page?: number
  scrollTop?: number
  scale?: number
  encoding?: string
  firstByte?: number
}

/** 书内搜索命中：位置信息可直接交给 goToSearchHit 跳转 */
export interface ReaderSearchHit {
  id: string
  /** 展示用来源，如章节名、页码或行号 */
  label: string
  /** 命中上下文（纯文本，已折叠空白） */
  excerpt: string
  position: BookmarkPosition
}

export interface ReaderSearchOptions {
  signal: AbortSignal
  /** 增量结果；实现应在扫描过程中分批回调 */
  onHits: (hits: ReaderSearchHit[]) => void
}

export interface ReaderNavigationHandle {
  getBookmarkSnapshot: () => BookmarkPosition | null
  goToBookmark: (position: BookmarkPosition) => Promise<void>
  /** 扫描整本书；命中会分批通过 onHits 返回 */
  search: (query: string, options: ReaderSearchOptions) => Promise<void>
  goToSearchHit: (hit: ReaderSearchHit) => Promise<void>
  /** 清除正文里的搜索高亮 */
  clearSearch: () => void
}

export interface TocItem {
  label: string
  href: string
  /** 1-based PDF page when the item comes from a PDF outline. */
  page?: number
  subitems?: TocItem[]
}
