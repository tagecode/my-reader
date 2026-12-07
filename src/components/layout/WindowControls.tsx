import { CopyIcon, MinusIcon, SquareIcon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { hasCustomWindowControls } from '@/lib/platform'
import { cn } from '@/lib/utils'

const controlClass =
  'app-no-drag grid h-full w-11 place-items-center text-muted-foreground outline-none transition-colors focus-visible:bg-accent focus-visible:text-foreground'

export function WindowControls({ className }: { className?: string }) {
  const { t } = useTranslation()
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    const api = window.electronAPI
    if (!api?.windowIsMaximized) return
    let cancelled = false
    void api.windowIsMaximized().then((value) => {
      if (!cancelled) setMaximized(value)
    })
    const unsubscribe = api.onWindowMaximizedChange?.(setMaximized)
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [])

  if (!hasCustomWindowControls) return null

  return (
    <div
      className={cn(
        'app-no-drag ml-1 flex h-full items-stretch border-l border-border/50',
        className,
      )}
    >
      <button
        type="button"
        className={cn(controlClass, 'hover:bg-accent hover:text-foreground')}
        aria-label={t('window.minimize')}
        title={t('window.minimize')}
        onClick={() => window.electronAPI?.windowMinimize()}
      >
        <MinusIcon className="size-3.5" strokeWidth={1.6} />
      </button>
      <button
        type="button"
        className={cn(controlClass, 'hover:bg-accent hover:text-foreground')}
        aria-label={
          maximized ? t('window.restore') : t('window.maximize')
        }
        title={maximized ? t('window.restore') : t('window.maximize')}
        onClick={() => window.electronAPI?.windowToggleMaximize()}
      >
        {maximized ? (
          <CopyIcon className="size-3.5" strokeWidth={1.6} />
        ) : (
          <SquareIcon className="size-3" strokeWidth={1.7} />
        )}
      </button>
      <button
        type="button"
        className={cn(
          controlClass,
          'hover:bg-[#d93a2b] hover:text-white focus-visible:bg-[#d93a2b] focus-visible:text-white',
        )}
        aria-label={t('window.close')}
        title={t('window.close')}
        onClick={() => window.electronAPI?.windowClose()}
      >
        <XIcon className="size-4" strokeWidth={1.6} />
      </button>
    </div>
  )
}
