import {
  ArrowUpDownIcon,
  ChevronDownIcon,
  CircleDotIcon,
  FileTextIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '@/stores/app-store'
import type {
  LibraryFormatFilter,
  LibrarySortField,
  LibraryStatusFilter,
} from '@/types/library'
import { cn } from '@/lib/utils'

const selectClassName =
  'h-9 appearance-none rounded-lg border border-transparent bg-muted/60 pr-7 pl-8 text-[12px] font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50'

function FilterSelect({
  id,
  testId,
  label,
  icon: Icon,
  value,
  onChange,
  disabled,
  children,
}: {
  id: string
  testId: string
  label: string
  icon: typeof ArrowUpDownIcon
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="relative">
      <Icon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
        strokeWidth={1.8}
      />
      <select
        id={id}
        data-testid={testId}
        aria-label={label}
        className={cn(selectClassName, 'min-w-[6.5rem]')}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {children}
      </select>
      <ChevronDownIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2 size-3 -translate-y-1/2 text-muted-foreground/70"
        strokeWidth={2}
      />
    </div>
  )
}

export function LibraryFilters() {
  const { t } = useTranslation()
  const librarySort = useAppStore((s) => s.librarySort)
  const libraryFormatFilter = useAppStore((s) => s.libraryFormatFilter)
  const libraryStatusFilter = useAppStore((s) => s.libraryStatusFilter)
  const importing = useAppStore((s) => s.importing)
  const setLibrarySort = useAppStore((s) => s.setLibrarySort)
  const setLibraryFormatFilter = useAppStore((s) => s.setLibraryFormatFilter)
  const setLibraryStatusFilter = useAppStore((s) => s.setLibraryStatusFilter)

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <FilterSelect
        id="library-sort"
        testId="library-sort"
        label={t('library.sortLabel')}
        icon={ArrowUpDownIcon}
        value={librarySort}
        disabled={importing}
        onChange={(value) => void setLibrarySort(value as LibrarySortField)}
      >
        <option value="recentRead">{t('library.sortRecentRead')}</option>
        <option value="recentImport">{t('library.sortRecentImport')}</option>
        <option value="title">{t('library.sortTitle')}</option>
        <option value="author">{t('library.sortAuthor')}</option>
        <option value="progress">{t('library.sortProgress')}</option>
      </FilterSelect>

      <FilterSelect
        id="library-format"
        testId="library-format"
        label={t('library.formatLabel')}
        icon={FileTextIcon}
        value={libraryFormatFilter}
        disabled={importing}
        onChange={(value) =>
          void setLibraryFormatFilter(value as LibraryFormatFilter)
        }
      >
        <option value="all">{t('library.formatAll')}</option>
        <option value="epub">EPUB</option>
        <option value="txt">TXT</option>
        <option value="pdf">PDF</option>
      </FilterSelect>

      <FilterSelect
        id="library-status"
        testId="library-status"
        label={t('library.statusLabel')}
        icon={CircleDotIcon}
        value={libraryStatusFilter}
        disabled={importing}
        onChange={(value) =>
          void setLibraryStatusFilter(value as LibraryStatusFilter)
        }
      >
        <option value="all">{t('library.statusAll')}</option>
        <option value="unread">{t('library.statusUnread')}</option>
        <option value="reading">{t('library.statusReading')}</option>
        <option value="read">{t('library.statusRead')}</option>
        <option value="favorite">{t('library.statusFavorite')}</option>
      </FilterSelect>
    </div>
  )
}
