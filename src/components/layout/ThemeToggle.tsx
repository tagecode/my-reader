import { MoonIcon, SunIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '@/stores/app-store'

export function ThemeToggle() {
  const { t } = useTranslation()
  const theme = useAppStore((s) => s.settings.theme ?? 'light')
  const applyTheme = useAppStore((s) => s.applyTheme)
  const isDark = theme === 'dark'

  const toggleTheme = () => {
    const next = isDark ? 'light' : 'dark'
    applyTheme(next)
    useAppStore.setState((state) => ({
      settings: { ...state.settings, theme: next },
    }))
    void window.electronAPI?.setSetting('theme', next)
  }

  return (
    <button
      type="button"
      className="app-no-drag grid size-8 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={isDark ? t('reader.dayMode') : t('reader.nightMode')}
      title={isDark ? t('reader.dayMode') : t('reader.nightMode')}
      onClick={toggleTheme}
    >
      {isDark ? (
        <SunIcon className="size-4" strokeWidth={1.7} />
      ) : (
        <MoonIcon className="size-4" strokeWidth={1.7} />
      )}
    </button>
  )
}
