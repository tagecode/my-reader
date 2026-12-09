import { MoonIcon, SunIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ThemeTone = 'light' | 'sepia' | 'dark' | 'black'

interface ThemePreviewCardProps {
  tone: ThemeTone
  label: string
  active: boolean
  onClick: () => void
}

const PALETTES: Record<
  ThemeTone,
  {
    shell: string
    line: string
    softLine: string
    dot: string
  }
> = {
  light: {
    shell: 'border-[#e6d8c7] bg-[#fbf5ec]',
    line: 'bg-[#c9b7a3]',
    softLine: 'bg-[#ddcdbb]',
    dot: 'bg-[#a3552f]',
  },
  sepia: {
    shell: 'border-[#dcc6a4] bg-[#efe0c6]',
    line: 'bg-[#b39467]',
    softLine: 'bg-[#cdb58f]',
    dot: 'bg-[#9a532f]',
  },
  dark: {
    shell: 'border-[#4a3a31] bg-[#2c221d]',
    line: 'bg-[#6d5a4d]',
    softLine: 'bg-[#54443a]',
    dot: 'bg-[#d08a5e]',
  },
  black: {
    shell: 'border-[#35302c] bg-[#11100f]',
    line: 'bg-[#5b534c]',
    softLine: 'bg-[#3a3531]',
    dot: 'bg-[#c4794f]',
  },
}

export function ThemePreviewCard({
  tone,
  label,
  active,
  onClick,
}: ThemePreviewCardProps) {
  const palette = PALETTES[tone]
  const isNight = tone === 'dark' || tone === 'black'

  return (
    <button
      type="button"
      data-testid={`theme-${tone}`}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'group flex flex-col gap-1.5 rounded-xl border p-1.5 text-left outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring/40',
        active
          ? 'border-primary/60 bg-primary/[0.06] ring-1 ring-primary/20'
          : 'border-border/70 bg-card hover:border-primary/30',
      )}
    >
      <span
        className={cn(
          'relative flex h-14 w-full flex-col justify-center gap-1 overflow-hidden rounded-lg border px-2.5',
          palette.shell,
        )}
      >
        <span className={cn('h-1 w-3/4 rounded-full', palette.line)} />
        <span className={cn('h-1 w-full rounded-full', palette.softLine)} />
        <span className={cn('h-1 w-2/3 rounded-full', palette.softLine)} />
        <span
          className={cn(
            'absolute right-1.5 bottom-1.5 size-1.5 rounded-full',
            palette.dot,
          )}
        />
      </span>
      <span className="flex items-center gap-1 px-0.5 text-[11px] font-medium">
        {isNight ? (
          <MoonIcon className="size-3 text-muted-foreground" strokeWidth={1.8} />
        ) : (
          <SunIcon className="size-3 text-muted-foreground" strokeWidth={1.8} />
        )}
        {label}
      </span>
    </button>
  )
}
