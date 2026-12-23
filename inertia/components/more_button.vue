<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { Ellipsis } from '@lucide/vue'
import { cn } from 'cn'
import { Button } from '~/components/ui/button'

/**
 * The "⋯" that opens the menu of a page or of a row, always the last
 * action (docs/ui.md). Its margins keep its dots on the inner margin of
 * what holds it, and its 44 px target out of the height of the row.
 */
const props = defineProps<{ label: string; class?: HTMLAttributes['class'] }>()
</script>

<template>
  <Button
    variant="ghost"
    size="icon"
    :class="cn('-my-2 -mr-3.5', props.class)"
    :aria-label="props.label"
  >
    <Ellipsis />
  </Button>
</template>
