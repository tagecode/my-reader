import { TypeIcon, XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { ThemePreviewCard } from '@/components/common/ThemePreviewCard'
import { useAppStore } from '@/stores/app-store'

interface ReaderSettingsPanelProps {
  fontSize: number
  readingWidth: number
  onFontSizeChange: (v: number) => void
  onReadingWidthChange: (v: number) => void
  onClose: () => void
}

export function ReaderSettingsPanel({
  fontSize,
  readingWidth,
  onFontSizeChange,
  onReadingWidthChange,
  onClose,
}: ReaderSettingsPanelProps) {
  const { t } = useTranslation()
  const settings = useAppStore((s) => s.settings)
  const applyTheme = useAppStore((s) => s.applyTheme)
  const loadSettings = useAppStore((s) => s.loadSettings)
  const theme = settings.theme ?? 'light'

  const handleThemeChange = async (value: 'light' | 'dark') => {
    applyTheme(value)
    await window.electronAPI?.setSetting('theme', value)
    await loadSettings()
  }

  return (
    <aside
      className="flex h-full w-[304px] flex-col border-l border-border/60 bg-card/95 shadow-xl backdrop-blur-xl"
      aria-label={t('reader.settingsTitle')}
    >
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-border/60 px-3.5">
        <h2 className="font-serif text-[15px] font-semibold tracking-tight">
          {t('reader.settingsTitle')}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 rounded-lg"
          aria-label={t('common.close')}
          title={t('common.close')}
          onClick={onClose}
        >
          <XIcon className="size-4" strokeWidth={1.8} />
        </Button>
      </header>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-5">
        <section className="flex flex-col gap-2.5">
          <Label>{t('reader.theme')}</Label>
          <div className="grid grid-cols-2 gap-2">
            <ThemePreviewCard
              active={theme === 'light'}
              label={t('reader.dayMode')}
              tone="light"
              onClick={() => void handleThemeChange('light')}
            />
            <ThemePreviewCard
              active={theme === 'dark'}
              label={t('reader.nightMode')}
              tone="dark"
              onClick={() => void handleThemeChange('dark')}
            />
          </div>
        </section>

        <Separator />

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="reader-font-size" className="flex items-center gap-1.5">
              <TypeIcon className="size-3.5 text-muted-foreground" strokeWidth={1.8} />
              {t('reader.fontSize')}
            </Label>
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
              {fontSize}px
            </span>
          </div>
          <input
            id="reader-font-size"
            type="range"
            min={14}
            max={28}
            value={fontSize}
            onChange={(e) => onFontSizeChange(Number(e.target.value))}
            className="range-warm w-full"
          />
        </section>

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="reader-width">{t('reader.readingWidth')}</Label>
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
              {readingWidth}px
            </span>
          </div>
          <input
            id="reader-width"
            type="range"
            min={480}
            max={960}
            step={20}
            value={readingWidth}
            onChange={(e) => onReadingWidthChange(Number(e.target.value))}
            className="range-warm w-full"
          />
        </section>

        <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
          <p className="mb-1.5 text-[9.5px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            {t('settings.previewLabel')}
          </p>
          <p
            className="font-serif leading-[1.9] text-foreground/85"
            style={{ fontSize: `${Math.min(Math.max(fontSize, 14), 20)}px` }}
          >
            {t('settings.previewText')}
          </p>
        </div>

        <div className="rounded-xl border border-border/60 bg-muted/40 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
          {t('reader.settingsHint')}
        </div>
      </div>
    </aside>
  )
}
