<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from 'cn'

/**
 * Foot of a ResponsiveDialog, "Cancel" first and the action last. It can
 * sit inside a form: it sticks to the bottom of the scrolling content, so
 * the fields scroll above it while its buttons stay in view.
 */
const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div
    data-slot="dialog-footer"
    :class="
      cn(
        'sticky bottom-0 z-10 -mx-4 border-t bg-popover px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]',
        'flex gap-2 *:h-auto *:min-h-11 *:flex-1 *:py-2 *:whitespace-normal *:last:flex-2',
        props.class
      )
    "
  >
    <slot />
  </div>
</template>
