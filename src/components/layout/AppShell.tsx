import { Sidebar } from '@/components/layout/Sidebar'
import { TitleBar } from '@/components/layout/TitleBar'
import { StatusMessage } from '@/components/ui/status-message'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '@/stores/app-store'

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const page = useAppStore((s) => s.page)
  const importing = useAppStore((s) => s.importing)

  if (page === 'reader') {
    return (
      <div className="flex h-screen flex-col overflow-hidden bg-background">
        {children}
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          {importing && page !== 'library' && (
            <StatusMessage
              variant="info"
              title={t('library.importingTitle')}
              className="mx-5 mt-4 shrink-0"
            >
              {t('library.importingShell')}
            </StatusMessage>
          )}
          {children}
        </main>
      </div>
    </div>
  )
}
