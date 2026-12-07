import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type StatusVariant = 'info' | 'success' | 'warning' | 'error'

const variantClass: Record<StatusVariant, string> = {
  info: 'border border-border/70 bg-muted/60 text-foreground',
  success: 'border border-primary/25 bg-primary/10 text-foreground',
  warning:
    'border border-amber-600/25 bg-amber-500/10 text-amber-900 dark:text-amber-100',
  error: 'border border-destructive/25 bg-destructive/8 text-destructive',
}

interface StatusMessageProps {
  variant?: StatusVariant
  title?: string
  children: ReactNode
  className?: string
}

export function StatusMessage({
  variant = 'info',
  title,
  children,
  className,
}: StatusMessageProps) {
  return (
    <div
      role="status"
      className={cn(
        'rounded-xl px-3.5 py-2.5 text-sm shadow-xs',
        variantClass[variant],
        className,
      )}
    >
      {title && <p className="mb-0.5 text-[13px] font-semibold">{title}</p>}
      <div className="text-[0.8125rem] leading-relaxed">{children}</div>
    </div>
  )
}
