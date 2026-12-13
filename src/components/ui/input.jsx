import * as React from "react"
import { cn } from "cn"

function Input({
  className,
  type,
  ...props
}) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-md border border-input bg-card px-3 py-2 text-[15px] leading-[1.5] text-ink transition-[border-color,box-shadow] duration-150 ease-out outline-none placeholder:text-ink-muted focus-visible:[outline:2px_solid_var(--fp-color-focus)] focus-visible:[outline-offset:2px] disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-subtle disabled:opacity-100 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
