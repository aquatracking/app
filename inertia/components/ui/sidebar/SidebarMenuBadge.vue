<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from 'cn'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div
    data-slot="sidebar-menu-badge"
    data-sidebar="menu-badge"
    :class="
      cn(
        'bg-foreground text-background pointer-events-none absolute top-1/2 right-3 h-5 min-w-5 -translate-y-1/2 rounded-full px-1.5 text-xs font-bold flex items-center justify-center tabular-nums select-none group-data-[collapsible=icon]:hidden',
        props.class
      )
    "
  >
    <slot />
  </div>
</template>
