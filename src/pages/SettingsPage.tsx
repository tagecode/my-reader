import {
  BookOpenIcon,
  CheckIcon,
  ClipboardIcon,
  DatabaseIcon,
  HardDriveIcon,
  LayoutGridIcon,
  ListIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TypeIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ThemePreviewCard } from '@/components/common/ThemePreviewCard'
import { UpdateSettings } from '@/components/settings/UpdateSettings'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageLoading } from '@/components/ui/page-state'
import { StatusMessage } from '@/components/ui/status-message'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { changeAppLocale } from '@/lib/i18n/change-locale'
import type { LocalePreference } from '@/lib/i18n/locale'
import { readerFontStack, type ReaderFontFamily } from '@/lib/reader-typography'
import { cn } from '@/lib/utils'
import { useAppStore, type LibraryView } from '@/stores/app-store'

const LOCALE_OPTIONS: { value: LocalePreference; labelKey: string }[] = [
  { value: 'system', labelKey: 'settings.languageSystem' },
  { value: 'zh-CN', labelKey: 'settings.languageZhCN' },
  { value: 'zh-TW', labelKey: 'settings.languageZhTW' },
  { value: 'en', labelKey: 'settings.languageEn' },
]

const TAB_ICONS = {
  reading: BookOpenIcon,
  general: SlidersHorizontalIcon,
  data: DatabaseIcon,
} as const

function ReadingStatsCard() {
  const { t } = useTranslation()
  const [stats, setStats] = useState<{
    totalSeconds: number
    todaySeconds: number
    activeDays: number
    finishedBooks: number
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    void window.electronAPI?.getReadingStats().then((next) => {
      if (!cancelled && next) setStats(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!stats) return null

  const duration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.round((seconds % 3600) / 60)
    if (hours === 0) return t('settings.statsMinutes', { minutes })
    return t('settings.statsHoursMinutes', { hours, minutes })
  }

  const items = [
    { id: 'stats-total', label: t('settings.statsTotal'), value: duration(stats.totalSeconds) },
    { id: 'stats-today', label: t('settings.statsToday'), value: duration(stats.todaySeconds) },
    { id: 'stats-days', label: t('settings.statsDays'), value: String(stats.activeDays) },
    { id: 'stats-finished', label: t('settings.statsFinished'), value: String(stats.finishedBooks) },
  ]

  return (
    <Card>
      <CardContent className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
        {items.map((item) => (
          <div key={item.id} className="flex flex-col gap-1">
            <span className="text-[11px] text-muted-foreground">{item.label}</span>
            <span
              data-testid={item.id}
              className="font-serif text-[19px] font-semibold tabular-nums"
            >
              {item.value}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function SettingsSectionHeading({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="mb-4 flex flex-col gap-1">
      <h2 className="font-serif text-[18px] font-semibold tracking-tight">{title}</h2>
      <p className="text-[12px] text-muted-foreground">{description}</p>
    </div>
  )
}

function ReadingSettingsForm({
  settings,
  onPersist,
  onReset,
}: {
  settings: Record<string, string>
  onPersist: (patch: Record<string, string>) => Promise<void>
  onReset: () => Promise<void>
}) {
  const { t } = useTranslation()
  const [fontSize, setFontSize] = useState(settings.fontSize ?? '18')
  const [readingWidth, setReadingWidth] = useState(settings.readingWidth ?? '720')
  const [fontFamily, setFontFamily] = useState<ReaderFontFamily>(
    settings.fontFamily === 'sans' ? 'sans' : 'serif',
  )
  const [lineHeight, setLineHeight] = useState(settings.lineHeight ?? '1.85')
  const [paragraphSpacing, setParagraphSpacing] = useState(
    settings.paragraphSpacing ?? '0.8',
  )
  const [pageMargin, setPageMargin] = useState(settings.pageMargin ?? '0')

  const previewSize = Number(fontSize) || 18
  const previewWidth = Math.min(Number(readingWidth) || 720, 560)
  const previewLineHeight = Number(lineHeight) || 1.85
  const previewParagraphSpacing = Number(paragraphSpacing) || 0

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-0">
        <CardTitle className="font-serif text-[16px]">
          {t('settings.readingDefaultsTitle')}
        </CardTitle>
        <CardDescription>{t('settings.readingDefaultsDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5 pt-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fontSize" className="flex items-center gap-1.5">
              <TypeIcon className="size-3.5 text-muted-foreground" strokeWidth={1.8} />
              {t('settings.fontSizeLabel')}
            </Label>
            <div className="relative">
              <Input
                id="fontSize"
                data-testid="font-size-input"
                type="number"
                min={12}
                max={32}
                className="pr-8 tabular-nums"
                value={fontSize}
                onChange={(e) => setFontSize(e.target.value)}
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-muted-foreground">
                px
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="readingWidth">{t('settings.readingWidthLabel')}</Label>
            <div className="relative">
              <Input
                id="readingWidth"
                data-testid="reading-width-input"
                type="number"
                min={480}
                max={1200}
                className="pr-8 tabular-nums"
                value={readingWidth}
                onChange={(e) => setReadingWidth(e.target.value)}
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-muted-foreground">
                px
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label>{t('settings.fontFamilyLabel')}</Label>
          <div className="grid max-w-[320px] grid-cols-2 gap-1.5 rounded-lg bg-muted/50 p-1">
            {(
              [
                ['serif', t('reader.fontSerif')],
                ['sans', t('reader.fontSans')],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                data-testid={`font-family-${value}`}
                aria-pressed={fontFamily === value}
                onClick={() => setFontFamily(value)}
                className={cn(
                  'rounded-md px-2 py-1.5 text-[12px] transition-colors',
                  fontFamily === value
                    ? 'bg-card font-medium shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                style={{ fontFamily: readerFontStack(value) }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lineHeight">{t('settings.lineHeightLabel')}</Label>
            <Input
              id="lineHeight"
              data-testid="line-height-input"
              type="number"
              min={1.3}
              max={2.4}
              step={0.05}
              className="tabular-nums"
              value={lineHeight}
              onChange={(e) => setLineHeight(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="paragraphSpacing">
              {t('settings.paragraphSpacingLabel')}
            </Label>
            <Input
              id="paragraphSpacing"
              data-testid="paragraph-spacing-input"
              type="number"
              min={0}
              max={2}
              step={0.1}
              className="tabular-nums"
              value={paragraphSpacing}
              onChange={(e) => setParagraphSpacing(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pageMargin">{t('settings.pageMarginLabel')}</Label>
            <Input
              id="pageMargin"
              data-testid="page-margin-input"
              type="number"
              min={0}
              max={64}
              step={4}
              className="tabular-nums"
              value={pageMargin}
              onChange={(e) => setPageMargin(e.target.value)}
            />
          </div>
        </div>

        <p className="-mt-1 text-[11px] text-muted-foreground">
          {t('settings.typographyHint')}
        </p>

        <div className="rounded-xl border border-border/60 bg-muted/25 p-4">
          <p className="mb-2 text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            {t('settings.previewLabel')}
          </p>
          <p
            className="mx-auto text-foreground/90"
            style={{
              fontSize: `${Math.min(Math.max(previewSize, 12), 28)}px`,
              maxWidth: previewWidth,
              fontFamily: readerFontStack(fontFamily),
              lineHeight: previewLineHeight,
              marginBottom: `${previewParagraphSpacing}em`,
            }}
          >
            {t('settings.previewText')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
          <Button
            data-testid="save-reading"
            className="w-fit"
            onClick={() =>
              void onPersist({
                fontSize,
                readingWidth,
                fontFamily,
                lineHeight,
                paragraphSpacing,
                pageMargin,
              })
            }
          >
            {t('settings.saveReading')}
          </Button>
          <Button
            data-testid="reset-settings"
            variant="outline"
            className="w-fit"
            onClick={() => void onReset()}
          >
            {t('settings.resetDefaults')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function ThemeSettings({
  theme,
  onThemeChange,
}: {
  theme: string
  onThemeChange: (value: string) => Promise<void>
}) {
  const { t } = useTranslation()

  return (
    <Card>
      <CardContent className="p-4">
        <div className="grid max-w-[560px] grid-cols-2 gap-2.5">
          <ThemePreviewCard
            tone="light"
            label={t('reader.dayMode')}
            active={theme === 'light'}
            onClick={() => void onThemeChange('light')}
          />
          <ThemePreviewCard
            tone="sepia"
            label={t('reader.sepiaMode')}
            active={theme === 'sepia'}
            onClick={() => void onThemeChange('sepia')}
          />
          <ThemePreviewCard
            tone="dark"
            label={t('reader.nightMode')}
            active={theme === 'dark'}
            onClick={() => void onThemeChange('dark')}
          />
          <ThemePreviewCard
            tone="black"
            label={t('reader.blackMode')}
            active={theme === 'black'}
            onClick={() => void onThemeChange('black')}
          />
        </div>
      </CardContent>
    </Card>
  )
}

function LibraryViewSettings({
  libraryView,
  onLibraryViewChange,
}: {
  libraryView: LibraryView
  onLibraryViewChange: (value: LibraryView) => Promise<void>
}) {
  const { t } = useTranslation()

  const options: { value: LibraryView; label: string; icon: typeof ListIcon }[] = [
    { value: 'list', label: t('settings.libraryLayoutList'), icon: ListIcon },
    { value: 'grid', label: t('settings.libraryLayoutGrid'), icon: LayoutGridIcon },
  ]

  return (
    <Card>
      <CardContent className="p-4">
        <div className="grid max-w-[560px] grid-cols-2 gap-2.5">
          {options.map(({ value, label, icon: Icon }) => {
            const active = libraryView === value
            return (
              <button
                key={value}
                type="button"
                data-testid={`library-layout-${value}`}
                aria-pressed={active}
                onClick={() => void onLibraryViewChange(value)}
                className={cn(
                  'flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                  active
                    ? 'border-primary/55 bg-primary/[0.06] text-foreground ring-1 ring-primary/15'
                    : 'border-border/70 bg-card text-muted-foreground hover:border-primary/30',
                )}
              >
                <span className="flex h-14 w-full items-center justify-center gap-1.5 rounded-lg bg-muted/40 px-2">
                  {value === 'grid' ? (
                    <span className="grid grid-cols-3 gap-1">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <span
                          key={i}
                          className="h-4 w-3 rounded-[2px] border border-current/20 bg-current/10"
                        />
                      ))}
                    </span>
                  ) : (
                    <span className="flex w-full flex-col gap-1">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <span key={i} className="flex items-center gap-1">
                          <span className="h-3 w-2.5 rounded-[2px] border border-current/20 bg-current/10" />
                          <span className="h-0.5 flex-1 rounded-full bg-current/20" />
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-1 text-[11.5px] font-medium">
                  <Icon className="size-3.5" strokeWidth={1.8} />
                  {label}
                </span>
              </button>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

function LanguageSettings({
  locale,
  onLocaleChange,
}: {
  locale: string
  onLocaleChange: (value: LocalePreference) => Promise<void>
}) {
  const { t } = useTranslation()

  return (
    <Card>
      <CardContent className="p-4">
        <div className="grid max-w-[560px] grid-cols-2 gap-2">
          {LOCALE_OPTIONS.map(({ value, labelKey }) => {
            const active = locale === value
            return (
              <button
                key={value}
                type="button"
                data-testid={`locale-${value}`}
                aria-pressed={active}
                onClick={() => void onLocaleChange(value)}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-[12.5px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                  active
                    ? 'border-primary/55 bg-primary/[0.06] font-medium'
                    : 'border-border/70 bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground',
                )}
              >
                {t(labelKey)}
                {active && <CheckIcon className="size-3.5 text-primary" strokeWidth={2} />}
              </button>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

export function SettingsPage() {
  const { t } = useTranslation()
  const settings = useAppStore((s) => s.settings)
  const loadSettings = useAppStore((s) => s.loadSettings)
  const applyTheme = useAppStore((s) => s.applyTheme)
  const [dataPath, setDataPath] = useState('')
  const [copied, setCopied] = useState(false)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info'
    message: string
  } | null>(null)

  const libraryView = useAppStore((s) => s.libraryView)
  const setLibraryView = useAppStore((s) => s.setLibraryView)
  const settingsFormKey = `${settings.fontSize ?? ''}|${settings.readingWidth ?? ''}|${settings.theme ?? ''}|${settings.locale ?? ''}`
  const theme = settings.theme ?? 'light'
  const locale = settings.locale ?? 'system'

  useEffect(() => {
    void loadSettings()
    if (window.electronAPI) {
      void window.electronAPI.getDataPath().then(setDataPath)
    }
  }, [loadSettings])

  const persist = async (patch: Record<string, string>) => {
    if (!window.electronAPI) return
    for (const [key, value] of Object.entries(patch)) {
      await window.electronAPI.setSetting(key, value)
    }
    await loadSettings()
    setFeedback({ variant: 'success', message: t('settings.saved') })
    setTimeout(() => setFeedback(null), 2500)
  }

  const handleThemeChange = async (value: string) => {
    applyTheme(value)
    await persist({ theme: value })
  }

  const handleLocaleChange = async (value: LocalePreference) => {
    await changeAppLocale(value)
    await persist({ locale: value })
  }

  const handleReset = async () => {
    if (!window.electronAPI) return
    await window.electronAPI.resetSettings()
    await loadSettings()
    const next = useAppStore.getState().settings
    applyTheme(next.theme ?? 'light')
    await changeAppLocale(next.locale ?? 'system')
    setFeedback({ variant: 'info', message: t('settings.resetDone') })
    setTimeout(() => setFeedback(null), 2500)
  }

  const handleCopyPath = async () => {
    if (!dataPath) return
    await navigator.clipboard.writeText(dataPath)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-5 pt-7 pb-12 sm:px-7 lg:px-9">
        <header className="flex flex-col gap-2">
          <span className="flex items-center gap-1.5 text-[10px] font-medium tracking-[0.16em] text-primary uppercase">
            <SparklesIcon className="size-3" strokeWidth={1.9} />
            {t('settings.eyebrow')}
          </span>
          <h1 className="font-serif text-[27px] leading-tight font-semibold tracking-tight">
            {t('settings.title')}
          </h1>
          <p className="max-w-xl text-[12.5px] leading-relaxed text-muted-foreground">
            {t('settings.pageDescription')}
          </p>
        </header>

        {feedback && (
          <StatusMessage variant={feedback.variant}>{feedback.message}</StatusMessage>
        )}

        <Tabs
          defaultValue="reading"
          orientation="vertical"
          className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8"
        >
          <div className="w-full shrink-0 lg:sticky lg:top-0 lg:w-[212px]">
          <TabsList className="w-full rounded-2xl border border-border/60 bg-card/60 p-1.5 shadow-xs data-[orientation=vertical]:bg-card/60">
            {(
              [
                ['reading', t('settings.tabReading'), t('settings.tabReadingDesc')],
                ['general', t('settings.tabGeneral'), t('settings.tabGeneralDesc')],
                ['data', t('settings.tabData'), t('settings.tabDataDesc')],
              ] as const
            ).map(([value, label, description]) => {
              const Icon = TAB_ICONS[value]
              return (
                <TabsTrigger
                  key={value}
                  value={value}
                  data-testid={`settings-tab-${value}`}
                  className="h-auto justify-start gap-2.5 px-2.5 py-2"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-border/60 bg-background/70 text-muted-foreground">
                    <Icon className="size-3.5" strokeWidth={1.8} />
                  </span>
                  <span className="flex flex-col items-start gap-0.5">
                    <span className="text-[12.5px] font-medium">{label}</span>
                    <span className="text-[10px] font-normal text-muted-foreground">
                      {description}
                    </span>
                  </span>
                </TabsTrigger>
              )
            })}
          </TabsList>
          </div>

          <div className="min-w-0 max-w-[760px] flex-1">
            <TabsContent value="reading" className="mt-0 flex flex-col gap-6">
              <section>
                <SettingsSectionHeading
                  title={t('settings.themeTitle')}
                  description={t('settings.themeDescription')}
                />
                <ThemeSettings theme={theme} onThemeChange={handleThemeChange} />
              </section>
              <section>
                <ReadingSettingsForm
                  key={settingsFormKey}
                  settings={settings}
                  onPersist={persist}
                  onReset={handleReset}
                />
              </section>
              <section>
                <SettingsSectionHeading
                  title={t('settings.readingStatsTitle')}
                  description={t('settings.readingStatsDescription')}
                />
                <ReadingStatsCard />
              </section>
            </TabsContent>

            <TabsContent value="general" className="mt-0 flex flex-col gap-6">
              <section>
                <SettingsSectionHeading
                  title={t('settings.libraryLayoutTitle')}
                  description={t('settings.libraryLayoutDescription')}
                />
                <LibraryViewSettings
                  libraryView={libraryView}
                  onLibraryViewChange={setLibraryView}
                />
              </section>
              <section>
                <SettingsSectionHeading
                  title={t('settings.languageTitle')}
                  description={t('settings.languageDescription')}
                />
                <LanguageSettings locale={locale} onLocaleChange={handleLocaleChange} />
              </section>
              <section>
                <SettingsSectionHeading
                  title={t('settings.updatesTitle')}
                  description={t('settings.updatesDescription')}
                />
                <UpdateSettings />
              </section>
            </TabsContent>

            <TabsContent value="data" className="mt-0 flex flex-col gap-6">
              <section>
                <SettingsSectionHeading
                  title={t('settings.dataTitle')}
                  description={t('settings.dataDescription')}
                />
                <Card>
                  <CardContent className="flex flex-col gap-2.5 p-4">
                    <div className="flex items-center gap-2 text-[13px] font-medium">
                      <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">
                        <HardDriveIcon className="size-3.5" strokeWidth={1.8} />
                      </span>
                      {t('settings.dbPath')}
                    </div>
                    {dataPath ? (
                      <div className="flex items-start gap-2 rounded-xl border border-border/60 bg-muted/40 p-2.5">
                        <code className="min-w-0 flex-1 text-[11.5px] leading-relaxed break-all text-muted-foreground">
                          {dataPath}
                        </code>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7 shrink-0 rounded-lg"
                          aria-label={copied ? t('settings.copied') : t('settings.copyPath')}
                          title={copied ? t('settings.copied') : t('settings.copyPath')}
                          onClick={() => void handleCopyPath()}
                        >
                          {copied ? (
                            <CheckIcon className="size-3.5 text-primary" strokeWidth={2} />
                          ) : (
                            <ClipboardIcon className="size-3.5" strokeWidth={1.8} />
                          )}
                        </Button>
                      </div>
                    ) : (
                      <PageLoading message={t('settings.loadingPath')} className="min-h-16" />
                    )}
                  </CardContent>
                </Card>
              </section>
            </TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  )
}
