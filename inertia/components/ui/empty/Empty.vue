<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from 'cn'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div
    data-slot="empty"
    :class="
      cn(
        'gap-4 rounded-drawer border bg-card p-6 text-card-foreground flex w-full min-w-0 flex-1 flex-col items-center justify-center text-center text-balance',
        props.class
      )
    "
  >
    <slot />
  </div>
</template>
