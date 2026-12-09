import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileSearchIcon, Loader2Icon, RefreshCwIcon, SearchIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { LibrarySearchHit, LibrarySearchStatus } from '@/types/library'
import { cn } from '@/lib/utils'

interface FullTextSearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (hit: LibrarySearchHit) => void
}

function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim()
  if (!needle) return <>{text}</>
  const index = text.toLocaleLowerCase().indexOf(needle.toLocaleLowerCase())
  if (index < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-[3px] bg-primary/20 px-0.5 text-foreground">
        {text.slice(index, index + needle.length)}
      </mark>
      {text.slice(index + needle.length)}
    </>
  )
}

interface BookGroup {
  bookId: string
  title: string
  author: string | null
  format: string
  hits: LibrarySearchHit[]
}

function groupHits(hits: LibrarySearchHit[]): BookGroup[] {
  const groups = new Map<string, BookGroup>()
  for (const hit of hits) {
    const existing = groups.get(hit.bookId)
    if (existing) {
      existing.hits.push(hit)
      continue
    }
    groups.set(hit.bookId, {
      bookId: hit.bookId,
      title: hit.title,
      author: hit.author,
      format: hit.format,
      hits: [hit],
    })
  }
  return [...groups.values()]
}

export function FullTextSearchDialog({
  open,
  onOpenChange,
  onSelect,
}: FullTextSearchDialogProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<LibrarySearchHit[]>([])
  const [status, setStatus] = useState<LibrarySearchStatus | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)

  const refreshStatus = useCallback(async () => {
    try {
      const next = await window.electronAPI.getSearchStatus()
      setStatus(next)
      return next
    } catch {
      return null
    }
  }, [])

  const rebuild = useCallback(async () => {
    setError(null)
    try {
      await window.electronAPI.ensureSearchIndex()
      await refreshStatus()
    } catch {
      setError(t('library.fullTextError'))
    }
  }, [refreshStatus, t])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      void refreshStatus()
      void window.electronAPI
        .ensureSearchIndex()
        .then(() => refreshStatus())
        .catch(() => setError(t('library.fullTextError')))
    }, 0)
    return () => window.clearTimeout(timer)
  }, [open, refreshStatus, t])

  useEffect(() => {
    if (!open || !status) return
    if (status.indexing === 0 && status.indexed >= status.total) return
    const timer = window.setTimeout(() => {
      void refreshStatus()
    }, 900)
    return () => window.clearTimeout(timer)
  }, [open, status, refreshStatus])

  const handleQueryChange = useCallback((value: string) => {
    setQuery(value)
    if (!value.trim()) {
      setHits([])
      setSearching(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const trimmed = query.trim()
    if (!trimmed) return
    const id = requestId.current + 1
    requestId.current = id
    const timer = window.setTimeout(() => {
      setSearching(true)
      void (async () => {
        try {
          const next = await window.electronAPI.searchLibrary(trimmed, 80)
          if (requestId.current !== id) return
          setHits(next)
          setError(null)
        } catch {
          if (requestId.current !== id) return
          setHits([])
          setError(t('library.fullTextError'))
        } finally {
          if (requestId.current === id) setSearching(false)
        }
      })()
    }, 240)
    return () => window.clearTimeout(timer)
  }, [query, open, t])

  const groups = groupHits(hits)
  const indexReady = status !== null && status.indexed >= status.total
  const indexBusy = status !== null && !indexReady

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="fulltext-dialog"
        className="flex max-h-[82vh] w-[calc(100%-2rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0"
      >
        <DialogHeader className="border-b border-border/60 px-5 pt-5 pb-3.5">
          <DialogTitle className="flex items-center gap-2 font-serif">
            <FileSearchIcon className="size-5 text-primary" />
            {t('library.fullTextTitle')}
          </DialogTitle>
          <DialogDescription>{t('library.fullTextDescription')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 border-b border-border/60 px-5 py-3.5">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              data-testid="fulltext-input"
              autoFocus
              value={query}
              onChange={(event) => handleQueryChange(event.target.value)}
              placeholder={t('library.fullTextPlaceholder')}
              className="h-10 bg-muted/40 pr-9 pl-9"
            />
            {searching && (
              <Loader2Icon className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-primary" />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-muted-foreground">
            <span data-testid="fulltext-status" className="inline-flex items-center gap-1.5">
              {indexBusy && <Loader2Icon className="size-3 animate-spin" />}
              {t('library.fullTextIndexStatus', {
                indexed: status?.indexed ?? 0,
                total: status?.total ?? 0,
              })}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="fulltext-rebuild"
              onClick={() => void rebuild()}
              className="h-6 gap-1 px-1.5 text-[11px]"
            >
              <RefreshCwIcon className="size-3" />
              {t('library.fullTextRebuild')}
            </Button>
            {status && status.errors.length > 0 && (
              <span className="text-destructive">
                {t('library.fullTextIndexErrors', { count: status.errors.length })}
              </span>
            )}
          </div>
        </div>

        <div className="min-h-[220px] flex-1 overflow-y-auto px-3 py-3">
          {error ? (
            <p className="px-2 py-8 text-center text-sm text-destructive">{error}</p>
          ) : !query.trim() ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
              <SearchIcon className="size-7 text-muted-foreground/50" />
              <p className="text-sm font-medium">{t('library.fullTextHint')}</p>
              <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                {t('library.fullTextHintDetail')}
              </p>
            </div>
          ) : groups.length === 0 && !searching ? (
            <div className="flex flex-col items-center gap-1.5 px-6 py-12 text-center">
              <FileSearchIcon className="size-7 text-muted-foreground/50" />
              <p className="text-sm font-medium">{t('library.fullTextNoResults')}</p>
              <p className="text-xs text-muted-foreground">
                {t('library.fullTextNoResultsHint')}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {groups.map((group) => (
                <section key={group.bookId} className="pb-2">
                  <header className="flex items-baseline gap-2 px-2 pt-2 pb-1.5">
                    <h3 className="truncate font-serif text-[13.5px] font-semibold">
                      {group.title}
                    </h3>
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-muted-foreground uppercase">
                      {group.format}
                    </span>
                    {group.author && (
                      <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                        {group.author}
                      </span>
                    )}
                    <span className="ml-auto shrink-0 text-[10px] text-muted-foreground tabular-nums">
                      {t('library.fullTextHitCount', { count: group.hits.length })}
                    </span>
                  </header>
                  {group.hits.map((hit, index) => (
                    <button
                      key={`${hit.bookId}-${hit.label}-${index}`}
                      type="button"
                      data-testid="fulltext-result"
                      onClick={() => onSelect(hit)}
                      className={cn(
                        'flex w-full flex-col gap-1 rounded-xl px-2.5 py-2 text-left transition-colors',
                        'hover:bg-accent/70 focus-visible:bg-accent/70 focus-visible:outline-none',
                      )}
                    >
                      <span className="text-[10.5px] font-medium tracking-wide text-primary">
                        {hit.label}
                      </span>
                      <span className="line-clamp-2 text-[12.5px] leading-relaxed text-foreground/90">
                        <Highlight text={hit.snippet} query={query} />
                      </span>
                    </button>
                  ))}
                </section>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
