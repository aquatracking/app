<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from 'cn'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div data-slot="dialog-header" :class="cn('flex flex-col gap-1.5 py-4 pr-14 pl-4', props.class)">
    <slot />
  </div>
</template>
