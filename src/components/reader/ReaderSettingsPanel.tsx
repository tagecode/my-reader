import { TypeIcon, XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'
import { ThemePreviewCard } from '@/components/common/ThemePreviewCard'
import { type ReaderTheme } from '@/lib/epub-reader-styles'
import {
  readerFontStack,
  type ReaderFontFamily,
} from '@/lib/reader-typography'
import { useAppStore } from '@/stores/app-store'
import type { Book } from '@/types/electron'

interface ReaderSettingsPanelProps {
  format: Book['format']
  fontSize: number
  readingWidth: number
  fontFamily: ReaderFontFamily
  lineHeight: number
  paragraphSpacing: number
  pageMargin: number
  customTypography: boolean
  onToggleCustomTypography: () => void
  onFontSizeChange: (v: number) => void
  onReadingWidthChange: (v: number) => void
  onFontFamilyChange: (v: ReaderFontFamily) => void
  onLineHeightChange: (v: number) => void
  onParagraphSpacingChange: (v: number) => void
  onPageMarginChange: (v: number) => void
  onClose: () => void
}

export function ReaderSettingsPanel({
  format,
  fontSize,
  readingWidth,
  fontFamily,
  lineHeight,
  paragraphSpacing,
  pageMargin,
  customTypography,
  onToggleCustomTypography,
  onFontSizeChange,
  onReadingWidthChange,
  onFontFamilyChange,
  onLineHeightChange,
  onParagraphSpacingChange,
  onPageMarginChange,
  onClose,
}: ReaderSettingsPanelProps) {
  const { t } = useTranslation()
  const settings = useAppStore((s) => s.settings)
  const applyTheme = useAppStore((s) => s.applyTheme)
  const loadSettings = useAppStore((s) => s.loadSettings)
  const theme = (settings.theme ?? 'light') as ReaderTheme

  const handleThemeChange = async (value: ReaderTheme) => {
    applyTheme(value)
    await window.electronAPI?.setSetting('theme', value)
    await loadSettings()
  }

  return (
    <aside
      className="flex h-full w-[304px] flex-col border-l border-border/60 bg-card shadow-xl"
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
        <section className="flex items-start justify-between gap-3 rounded-xl border border-border/60 bg-muted/25 p-3">
          <div className="min-w-0">
            <p className="text-[12px] font-medium">
              {t('reader.perBookTypography')}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">
              {t('reader.perBookTypographyHint')}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={customTypography}
            aria-label={t('reader.perBookTypography')}
            data-testid="reader-custom-typography"
            onClick={onToggleCustomTypography}
            className={cn(
              'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors',
              customTypography ? 'bg-primary' : 'bg-foreground/15',
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 left-0.5 size-4 rounded-full bg-card shadow-xs transition-transform',
                customTypography && 'translate-x-4',
              )}
            />
          </button>
        </section>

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
              active={theme === 'sepia'}
              label={t('reader.sepiaMode')}
              tone="sepia"
              onClick={() => void handleThemeChange('sepia')}
            />
            <ThemePreviewCard
              active={theme === 'dark'}
              label={t('reader.nightMode')}
              tone="dark"
              onClick={() => void handleThemeChange('dark')}
            />
            <ThemePreviewCard
              active={theme === 'black'}
              label={t('reader.blackMode')}
              tone="black"
              onClick={() => void handleThemeChange('black')}
            />
          </div>
        </section>

        <Separator />

        <section className="flex flex-col gap-2.5">
          <Label>{t('reader.fontFamily')}</Label>
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-muted/50 p-1">
            {(
              [
                ['serif', t('reader.fontSerif')],
                ['sans', t('reader.fontSans')],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                data-testid={`reader-font-${value}`}
                aria-pressed={fontFamily === value}
                onClick={() => onFontFamilyChange(value)}
                className={
                  fontFamily === value
                    ? 'rounded-md bg-card px-2 py-1.5 text-[12px] font-medium shadow-xs'
                    : 'rounded-md px-2 py-1.5 text-[12px] text-muted-foreground transition-colors hover:text-foreground'
                }
                style={{ fontFamily: readerFontStack(value) }}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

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
          <Slider
            id="reader-font-size"
            ariaLabel={t('reader.fontSize')}
            min={14}
            max={28}
            value={fontSize}
            onValueChange={onFontSizeChange}
          />
        </section>

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="reader-width">{t('reader.readingWidth')}</Label>
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
              {readingWidth}px
            </span>
          </div>
          <Slider
            id="reader-width"
            ariaLabel={t('reader.readingWidth')}
            min={480}
            max={960}
            step={20}
            value={readingWidth}
            onValueChange={onReadingWidthChange}
          />
        </section>

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="reader-line-height">{t('reader.lineHeight')}</Label>
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
              {lineHeight.toFixed(2)}
            </span>
          </div>
          <Slider
            id="reader-line-height"
            ariaLabel={t('reader.lineHeight')}
            min={1.3}
            max={2.4}
            step={0.05}
            value={lineHeight}
            onValueChange={onLineHeightChange}
          />
        </section>

        {['epub', 'mobi', 'azw3', 'fb2'].includes(format) && (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="reader-paragraph-spacing">
                {t('reader.paragraphSpacing')}
              </Label>
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                {paragraphSpacing.toFixed(1)}em
              </span>
            </div>
            <Slider
              id="reader-paragraph-spacing"
              ariaLabel={t('reader.paragraphSpacing')}
              min={0}
              max={2}
              step={0.1}
              value={paragraphSpacing}
              onValueChange={onParagraphSpacingChange}
            />
          </section>

        )}

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="reader-page-margin">{t('reader.pageMargin')}</Label>
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
              {pageMargin}px
            </span>
          </div>
          <Slider
            id="reader-page-margin"
            ariaLabel={t('reader.pageMargin')}
            min={0}
            max={64}
            step={4}
            value={pageMargin}
            onValueChange={onPageMarginChange}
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
