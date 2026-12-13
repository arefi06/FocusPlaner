import * as React from "react"
import { cva } from "class-variance-authority";
import { cn } from "cn"
import { Slot } from "radix-ui"

const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-3 py-0 text-[12px] font-semibold leading-[1.2] tracking-[0.01em] whitespace-nowrap focus-visible:[outline:2px_solid_var(--fp-color-focus)] focus-visible:[outline-offset:2px] [&>svg]:pointer-events-none [&>svg]:size-[18px]!",
  {
    variants: {
      variant: {
        default: "bg-surface-sunken text-ink-muted",
        "type-task": "bg-primary-soft text-primary",
        "type-break": "bg-break-badge text-ink",
        secondary: "bg-surface-sunken text-ink-muted",
        destructive: "bg-skipped-soft text-danger",
        outline: "border-border text-ink",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
