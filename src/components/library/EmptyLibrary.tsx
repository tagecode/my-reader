import { BookOpenIcon, FolderUpIcon, UploadIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface EmptyLibraryProps {
  onImport: () => void
  dragActive?: boolean
  disabled?: boolean
}

export function EmptyLibrary({
  onImport,
  dragActive,
  disabled,
}: EmptyLibraryProps) {
  const { t } = useTranslation()

  return (
    <div
      data-testid="library-empty"
      className={cn(
        'relative flex min-h-[420px] flex-1 flex-col items-center justify-center overflow-hidden rounded-3xl border border-dashed p-10 text-center transition-colors duration-300',
        dragActive
          ? 'border-primary bg-primary/[0.06]'
          : 'border-border-strong/45 bg-card/40',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 size-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,var(--primary-soft)_0%,transparent_68%)] opacity-70"
      />

      <div className="relative mb-6 flex h-24 w-32 items-end justify-center">
        <span
          aria-hidden
          className="absolute bottom-1 left-3 h-16 w-10 -rotate-12 rounded-md border border-primary/15 bg-primary/10 shadow-sm"
        />
        <span
          aria-hidden
          className="absolute bottom-0 right-3 h-20 w-11 rotate-12 rounded-md border border-primary/15 bg-primary/[0.07] shadow-sm"
        />
        <span className="relative grid size-20 place-items-center rounded-2xl border border-primary/20 bg-card text-primary shadow-md">
          {dragActive ? (
            <FolderUpIcon className="size-9" strokeWidth={1.4} />
          ) : (
            <BookOpenIcon className="size-9" strokeWidth={1.4} />
          )}
        </span>
      </div>

      <div className="relative flex max-w-md flex-col items-center gap-2">
        <h2 className="font-serif text-2xl font-semibold tracking-tight">
          {dragActive ? t('library.dropTitle') : t('library.emptyTitle')}
        </h2>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          {dragActive ? t('library.dropHint') : t('library.emptyDescription')}
        </p>
      </div>

      <div className="relative mt-6 flex flex-col items-center gap-3">
        <Button size="lg" onClick={onImport} disabled={disabled}>
          <UploadIcon className="size-4" strokeWidth={1.8} />
          {disabled ? t('common.importing') : t('library.importBooks')}
        </Button>
        <p className="text-[11px] tracking-wide text-muted-foreground/80">
          {t('library.emptyFormats')}
        </p>
      </div>
    </div>
  )
}
