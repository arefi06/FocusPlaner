"use client"

import * as React from "react"
import { cva } from "class-variance-authority";
import { cn } from "cn"
import { Toggle as TogglePrimitive } from "radix-ui"

const toggleVariants = cva(
  "group/toggle inline-flex items-center justify-center gap-1 rounded-sm text-[13px] font-medium leading-[1.2] whitespace-nowrap text-ink-muted transition-[color,background-color,border-color,box-shadow] duration-150 ease-out outline-none hover:bg-surface-sunken hover:text-ink focus-visible:[outline:2px_solid_var(--fp-color-focus)] focus-visible:[outline-offset:2px] disabled:pointer-events-none disabled:bg-surface-sunken disabled:text-ink-subtle disabled:shadow-none aria-invalid:border-destructive data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary-hover [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        outline: "border border-input bg-transparent hover:bg-surface-sunken",
      },
      size: {
        default: "h-8 min-w-8 px-3",
        sm: "h-7 min-w-7 rounded-sm px-2.5 text-[12px]",
        lg: "h-9 min-w-9 px-3",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Toggle({
  className,
  variant = "default",
  size = "default",
  ...props
}) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Toggle, toggleVariants }
