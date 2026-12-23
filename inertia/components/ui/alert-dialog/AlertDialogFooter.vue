<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from 'cn'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div
    data-slot="alert-dialog-footer"
    :class="
      cn(
        'flex gap-2 *:h-auto *:min-h-11 *:flex-1 *:py-2 *:whitespace-normal *:last:flex-2',
        props.class
      )
    "
  >
    <slot />
  </div>
</template>
