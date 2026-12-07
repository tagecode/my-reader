import { MoonIcon, SunIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ThemePreviewCardProps {
  tone: 'light' | 'dark'
  label: string
  active: boolean
  onClick: () => void
}

export function ThemePreviewCard({
  tone,
  label,
  active,
  onClick,
}: ThemePreviewCardProps) {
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
          tone === 'light'
            ? 'border-[#e6d8c7] bg-[#fbf5ec]'
            : 'border-[#4a3a31] bg-[#2c221d]',
        )}
      >
        <span
          className={cn(
            'h-1 w-3/4 rounded-full',
            tone === 'light' ? 'bg-[#c9b7a3]' : 'bg-[#6d5a4d]',
          )}
        />
        <span
          className={cn(
            'h-1 w-full rounded-full',
            tone === 'light' ? 'bg-[#ddcdbb]' : 'bg-[#54443a]',
          )}
        />
        <span
          className={cn(
            'h-1 w-2/3 rounded-full',
            tone === 'light' ? 'bg-[#ddcdbb]' : 'bg-[#54443a]',
          )}
        />
        <span
          className={cn(
            'absolute right-1.5 bottom-1.5 size-1.5 rounded-full',
            tone === 'light' ? 'bg-[#a3552f]' : 'bg-[#d08a5e]',
          )}
        />
      </span>
      <span className="flex items-center gap-1 px-0.5 text-[11px] font-medium">
        {tone === 'light' ? (
          <SunIcon className="size-3 text-muted-foreground" strokeWidth={1.8} />
        ) : (
          <MoonIcon className="size-3 text-muted-foreground" strokeWidth={1.8} />
        )}
        {label}
      </span>
    </button>
  )
}
