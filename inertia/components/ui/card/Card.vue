<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from 'cn'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div
    data-slot="card"
    :class="
      cn(
        'bg-card text-card-foreground gap-4 overflow-hidden rounded-drawer border py-4 text-sm has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 flex flex-col',
        props.class
      )
    "
  >
    <slot />
  </div>
</template>
