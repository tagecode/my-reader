import {
  ArrowUpDownIcon,
  CircleDotIcon,
  FileTextIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Select } from '@/components/ui/select'
import { useAppStore } from '@/stores/app-store'
import type {
  LibraryFormatFilter,
  LibrarySortField,
  LibraryStatusFilter,
} from '@/types/library'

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
      <Select
        testId="library-sort"
        ariaLabel={t('library.sortLabel')}
        icon={ArrowUpDownIcon}
        value={librarySort}
        disabled={importing}
        onValueChange={(value) => void setLibrarySort(value as LibrarySortField)}
        options={[
          { value: 'recentRead', label: t('library.sortRecentRead') },
          { value: 'recentImport', label: t('library.sortRecentImport') },
          { value: 'title', label: t('library.sortTitle') },
          { value: 'author', label: t('library.sortAuthor') },
          { value: 'progress', label: t('library.sortProgress') },
        ]}
      />

      <Select
        testId="library-format"
        ariaLabel={t('library.formatLabel')}
        icon={FileTextIcon}
        value={libraryFormatFilter}
        disabled={importing}
        onValueChange={(value) =>
          void setLibraryFormatFilter(value as LibraryFormatFilter)
        }
        options={[
          { value: 'all', label: t('library.formatAll') },
          { value: 'epub', label: 'EPUB' },
          { value: 'txt', label: 'TXT' },
          { value: 'pdf', label: 'PDF' },
        ]}
      />

      <Select
        testId="library-status"
        ariaLabel={t('library.statusLabel')}
        icon={CircleDotIcon}
        value={libraryStatusFilter}
        disabled={importing}
        onValueChange={(value) =>
          void setLibraryStatusFilter(value as LibraryStatusFilter)
        }
        options={[
          { value: 'all', label: t('library.statusAll') },
          { value: 'unread', label: t('library.statusUnread') },
          { value: 'reading', label: t('library.statusReading') },
          { value: 'read', label: t('library.statusRead') },
          { value: 'favorite', label: t('library.statusFavorite') },
        ]}
      />
    </div>
  )
}
