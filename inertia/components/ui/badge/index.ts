import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export { default as Badge } from './Badge.vue'

export const badgeVariants = cva(
  'inline-flex min-h-6 w-fit shrink-0 items-center justify-center gap-1 rounded-tag border border-transparent px-1.5 text-[0.8125rem] font-medium whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3.5!',
  {
    variants: {
      variant: {
        secondary: 'bg-secondary text-secondary-foreground',
        outline: 'border-border text-foreground',
        destructive: 'bg-destructive/10 text-destructive',
        /** What has waited too long: neutral, full and dark, never red. */
        solid: 'bg-foreground font-semibold text-background',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  }
)
export type BadgeVariants = VariantProps<typeof badgeVariants>
