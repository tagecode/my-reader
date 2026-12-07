import { cn } from '@/lib/utils'

interface SliderProps {
  id: string
  ariaLabel: string
  min: number
  max: number
  step?: number
  value: number
  onValueChange: (value: number) => void
  className?: string
}

/**
 * 自绘滑块：原生 range 仅作为透明交互层，保证键盘、读屏和步进行为一致，
 * 视觉轨道与滑块完全由设计系统绘制，避免各平台外观差异。
 */
export function Slider({
  id,
  ariaLabel,
  min,
  max,
  step = 1,
  value,
  onValueChange,
  className,
}: SliderProps) {
  const percent = ((value - min) / (max - min)) * 100
  const clamped = Math.min(100, Math.max(0, percent))

  return (
    <div className={cn('relative flex h-6 w-full items-center', className)}>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        onChange={(event) => onValueChange(Number(event.target.value))}
        className="peer absolute inset-0 z-10 h-full w-full cursor-pointer appearance-none bg-transparent opacity-0"
      />
      <div className="pointer-events-none relative h-1.5 w-full rounded-full bg-foreground/10">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-primary"
          style={{ width: `${clamped}%` }}
        />
        <div
          className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary shadow-[0_1px_6px_rgba(140,70,40,0.35)] transition-transform duration-150 peer-hover:scale-110 peer-focus-visible:ring-4 peer-focus-visible:ring-primary/25"
          style={{ left: `${clamped}%` }}
        />
      </div>
    </div>
  )
}
