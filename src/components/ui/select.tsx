import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SelectOption {
  value: string
  label: string
}

interface SelectProps {
  testId: string
  ariaLabel: string
  value: string
  options: SelectOption[]
  onValueChange: (value: string) => void
  icon?: LucideIcon
  disabled?: boolean
  align?: 'start' | 'center' | 'end'
  className?: string
}

/**
 * 统一的自绘下拉选择器，替代各平台外观不一致的原生 select。
 * 基于 DropdownMenu 实现，保留键盘操作与读屏语义。
 */
export function Select({
  testId,
  ariaLabel,
  value,
  options,
  onValueChange,
  icon: Icon,
  disabled,
  align = 'start',
  className,
}: SelectProps) {
  const selected = options.find((option) => option.value === value)

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild disabled={disabled}>
        <button
          type="button"
          data-testid={testId}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(
            'group inline-flex h-9 min-w-[7rem] items-center gap-1.5 rounded-lg border border-transparent bg-muted/60 px-2.5 text-[12px] font-medium text-foreground',
            'outline-none transition-colors hover:bg-muted',
            'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40',
            'data-[state=open]:border-primary/25 data-[state=open]:bg-card data-[state=open]:shadow-xs',
            'disabled:cursor-not-allowed disabled:opacity-50',
            className,
          )}
        >
          {Icon && (
            <Icon
              aria-hidden
              className="size-3.5 shrink-0 text-muted-foreground"
              strokeWidth={1.8}
            />
          )}
          <span className="min-w-0 flex-1 truncate text-left">
            {selected?.label ?? value}
          </span>
          <ChevronDownIcon
            aria-hidden
            className="size-3 shrink-0 text-muted-foreground/70 transition-transform duration-200 group-data-[state=open]:rotate-180"
            strokeWidth={2}
          />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={6}
          className={cn(
            'z-[70] min-w-[var(--radix-dropdown-menu-trigger-width)] rounded-xl border border-border/70 bg-popover/95 p-1.5 shadow-lg backdrop-blur-xl',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
            'data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1',
          )}
        >
          <DropdownMenu.RadioGroup value={value} onValueChange={onValueChange}>
            {options.map((option) => (
              <DropdownMenu.RadioItem
                key={option.value}
                value={option.value}
                data-testid={`${testId}-option-${option.value}`}
                className={cn(
                  'relative flex h-8 cursor-pointer items-center rounded-lg pr-8 pl-2.5 text-[12px] font-medium text-foreground/85 select-none',
                  'outline-none transition-colors',
                  'data-[highlighted]:bg-muted data-[highlighted]:text-foreground',
                  'data-[state=checked]:bg-primary-soft data-[state=checked]:text-primary',
                )}
              >
                <span className="truncate">{option.label}</span>
                <DropdownMenu.ItemIndicator className="absolute right-2 grid size-4 place-items-center">
                  <CheckIcon className="size-3.5" strokeWidth={2.2} />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
