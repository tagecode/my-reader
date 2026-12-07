import {
  BookmarkIcon,
  ListTreeIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TocTree } from '@/components/reader/TocTree'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { parseBookmarkPosition } from '@/hooks/useBookmarks'
import { flattenToc, TOC_SEARCH_THRESHOLD } from '@/lib/toc-utils'
import { cn, formatPercent } from '@/lib/utils'
import type { Bookmark } from '@/types/electron'
import type { TocItem } from '@/types/reader-navigation'

export type ReaderSidebarTab = 'toc' | 'bookmarks'

interface ReaderSidebarProps {
  toc: TocItem[]
  showToc: boolean
  activeTab: ReaderSidebarTab
  onTabChange: (tab: ReaderSidebarTab) => void
  bookmarks: Bookmark[]
  bookmarksLoading: boolean
  onTocSelect: (href: string) => void
  onBookmarkSelect: (bookmark: Bookmark) => void
  onBookmarkRemove: (id: string) => void
  onClose: () => void
}

export function ReaderSidebar({
  toc,
  showToc,
  activeTab,
  onTabChange,
  bookmarks,
  bookmarksLoading,
  onTocSelect,
  onBookmarkSelect,
  onBookmarkRemove,
  onClose,
}: ReaderSidebarProps) {
  const { t } = useTranslation()
  const [tocQuery, setTocQuery] = useState('')

  const effectiveTab = showToc ? activeTab : 'bookmarks'
  const flatTocCount = useMemo(() => flattenToc(toc).length, [toc])
  const showTocSearch = flatTocCount >= TOC_SEARCH_THRESHOLD

  return (
    <aside
      className="flex h-full w-[288px] flex-col border-r border-border/60 bg-card/95 shadow-xl backdrop-blur-xl"
      aria-label={t('reader.sidebar')}
    >
      <Tabs
        value={effectiveTab}
        onValueChange={(v) => onTabChange(v as ReaderSidebarTab)}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <div className="flex h-11 shrink-0 items-center gap-1.5 border-b border-border/60 px-2">
          <TabsList
            className={cn(
              'grid h-8 flex-1 rounded-xl',
              showToc ? 'grid-cols-2' : 'grid-cols-1',
            )}
          >
            {showToc && (
              <TabsTrigger
                data-testid="sidebar-tab-toc"
                value="toc"
                className="h-6 gap-1.5 text-[12px]"
              >
                <ListTreeIcon className="size-3.5" strokeWidth={1.8} />
                {t('reader.toc')}
              </TabsTrigger>
            )}
            <TabsTrigger
              data-testid="sidebar-tab-bookmarks"
              value="bookmarks"
              className={cn('h-6 gap-1.5 text-[12px]', !showToc && 'col-span-1')}
            >
              <BookmarkIcon className="size-3.5" strokeWidth={1.8} />
              {t('reader.bookmarks')}
            </TabsTrigger>
          </TabsList>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 shrink-0 rounded-lg"
            aria-label={t('common.close')}
            title={t('common.close')}
            onClick={onClose}
          >
            <XIcon className="size-4" strokeWidth={1.8} />
          </Button>
        </div>

        {showToc && (
          <TabsContent
            value="toc"
            className="mt-0 flex min-h-0 flex-1 flex-col gap-2 p-2.5"
          >
            {showTocSearch && (
              <div className="relative shrink-0">
                <SearchIcon
                  className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.8}
                />
                <Input
                  data-testid="toc-search"
                  className="h-8 rounded-lg bg-muted/40 pl-8 text-xs"
                  placeholder={t('reader.tocSearchPlaceholder', {
                    count: flatTocCount,
                  })}
                  value={tocQuery}
                  onChange={(e) => setTocQuery(e.target.value)}
                />
              </div>
            )}
            <div className="min-h-0 flex-1">
              {toc.length > 0 ? (
                <TocTree items={toc} onSelect={onTocSelect} searchQuery={tocQuery} />
              ) : (
                <p className="px-2 py-6 text-center text-[13px] text-muted-foreground">
                  {t('reader.tocEmpty')}
                </p>
              )}
            </div>
          </TabsContent>
        )}

        <TabsContent
          value="bookmarks"
          className="mt-0 min-h-0 flex-1 overflow-y-auto p-2"
        >
          {bookmarksLoading ? (
            <p className="px-2 py-6 text-center text-[13px] text-muted-foreground">
              {t('common.loading')}
            </p>
          ) : bookmarks.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
              <span className="grid size-12 place-items-center rounded-2xl border border-border/60 bg-background shadow-xs">
                <BookmarkIcon
                  className="size-5 text-muted-foreground/70"
                  strokeWidth={1.6}
                />
              </span>
              <p className="text-[13px] font-medium">{t('reader.bookmarksEmpty')}</p>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {t('reader.bookmarksHint')}
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {bookmarks.map((bookmark) => {
                const position = parseBookmarkPosition(bookmark.position)
                const subtitle =
                  bookmark.progress_percent != null
                    ? formatPercent(bookmark.progress_percent)
                    : position?.label

                return (
                  <li
                    key={bookmark.id}
                    data-testid="bookmark-item"
                    data-bookmark-id={bookmark.id}
                    className="group flex items-start gap-1 rounded-xl border border-transparent p-0.5 transition-colors hover:border-border/60 hover:bg-background"
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      onClick={() => onBookmarkSelect(bookmark)}
                    >
                      <p className="truncate font-serif text-[13px] font-medium">
                        {bookmark.label}
                      </p>
                      {subtitle && (
                        <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                          <span className="size-1 rounded-full bg-primary/60" />
                          {subtitle}
                        </p>
                      )}
                    </button>
                    <Button
                      data-testid="bookmark-remove"
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0 rounded-lg text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:text-destructive"
                      aria-label={t('reader.removeBookmark')}
                      onClick={() => void onBookmarkRemove(bookmark.id)}
                    >
                      <Trash2Icon className="size-3.5" strokeWidth={1.8} />
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </aside>
  )
}
