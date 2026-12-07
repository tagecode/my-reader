import { BookMarkedIcon, ShieldCheckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { WindowControls } from '@/components/layout/WindowControls'
import { isMac } from '@/lib/platform'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/stores/app-store'

export function TitleBar() {
  const { t } = useTranslation()
  const page = useAppStore((s) => s.page)

  const pageLabel =
    page === 'settings' ? t('nav.settings') : t('nav.library')

  return (
    <header
      className={cn(
        'app-drag relative z-40 flex h-11 shrink-0 items-center justify-between border-b border-border/60 bg-background/80 backdrop-blur-xl',
        isMac && 'titlebar-mac',
      )}
      onDoubleClick={(event) => {
        if (
          (event.target as HTMLElement).closest(
            'button, a, input, [role="button"]',
          )
        ) {
          return
        }
        window.electronAPI?.windowToggleMaximize()
      }}
    >
      <div className="flex min-w-0 items-center gap-2.5 pl-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-xs">
          <BookMarkedIcon className="size-3.5" strokeWidth={1.9} />
        </span>
        <span className="truncate text-[13px] font-semibold tracking-[0.01em]">
          {t('app.name')}
        </span>
        <span className="mx-0.5 h-3.5 w-px bg-border" aria-hidden />
        <span className="truncate text-[11px] text-muted-foreground">
          {pageLabel}
        </span>
      </div>

      <div className="app-no-drag flex h-full shrink-0 items-center gap-1 pr-1.5">
        <span className="mr-1 hidden items-center gap-1.5 rounded-full border border-border/60 bg-surface/70 px-2.5 py-1 text-[10px] tracking-wide text-muted-foreground lg:inline-flex">
          <ShieldCheckIcon className="size-3 text-success" strokeWidth={1.8} />
          {t('titlebar.localOnly')}
        </span>
        <ThemeToggle />
        <WindowControls />
      </div>
    </header>
  )
}
