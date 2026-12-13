import * as React from "react"
import { cva } from "class-variance-authority";
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent bg-clip-padding text-[15px] font-semibold leading-[1.2] tracking-[-0.01em] whitespace-nowrap transition-[color,background-color,border-color,box-shadow] duration-150 ease-out outline-none select-none focus-visible:[outline:2px_solid_var(--fp-color-focus)] focus-visible:[outline-offset:2px] disabled:pointer-events-none disabled:bg-surface-sunken disabled:text-ink-subtle disabled:shadow-none aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_6px_14px_rgba(53,55,82,0.26)] hover:bg-primary-hover active:bg-primary-pressed",
        outline:
          "border-border bg-card text-ink hover:bg-surface-sunken aria-expanded:bg-surface-sunken",
        secondary:
          "bg-surface-sunken text-ink hover:bg-border aria-expanded:bg-border",
        ghost:
          "bg-transparent text-ink-muted hover:bg-surface-sunken hover:text-ink aria-expanded:bg-surface-sunken aria-expanded:text-ink",
        destructive:
          "bg-transparent text-danger hover:bg-skipped-soft",
        link:
          "h-auto gap-1.5 px-0 text-[14px] font-normal text-primary hover:text-primary-hover",
        chip:
          "border-border bg-card text-ink-muted hover:bg-surface-sunken",
        "chip-selected":
          "border-primary bg-primary text-primary-foreground hover:bg-primary-hover",
      },
      size: {
        default: "h-[38px] px-4",
        sm: "h-9 px-3 text-[14px]",
        lg: "h-[38px] px-4",
        icon:
          "size-[30px] rounded-sm after:absolute after:-inset-[3px] after:content-['']",
        "icon-sm":
          "size-[30px] rounded-sm after:absolute after:-inset-[3px] after:content-['']",
        "icon-lg": "size-[38px] rounded-md",
        link: "h-auto px-0",
        chip:
          "h-8 rounded-full px-3 text-[12px] font-semibold tracking-[0.01em]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
