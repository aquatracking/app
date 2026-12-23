<script lang="ts" setup>
import type { HTMLAttributes } from 'vue'
import { cn } from 'cn'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div data-slot="drawer-header" :class="cn('gap-1.5 p-4 flex flex-col', props.class)">
    <slot />
  </div>
</template>
