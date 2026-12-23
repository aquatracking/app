<script setup lang="ts">
import { computed } from 'vue'
import { Badge } from '~/components/ui/badge'
import { type DueMark, useRoutine } from '~/composables/use_routine'

/**
 * The mark of a recurring task or a planned entry
 * (docs/features/15-routine.md, "Marque"): "Overdue" a filled neutral
 * badge, solid and dark after 7 days, "Today" an outlined one, "In N
 * days" a secondary text without badge. Never the status colours, kept
 * for the target ranges (docs/ui.md).
 */
const props = defineProps<{ mark: DueMark }>()

const { markLabel } = useRoutine()

/** Days overdue after which the badge gets heavier. */
const LONG_OVERDUE_DAYS = 7

const variant = computed(() => {
  if (props.mark.status === 'today') {
    return 'outline'
  }
  return props.mark.days > LONG_OVERDUE_DAYS ? 'solid' : 'secondary'
})
</script>

<template>
  <span
    v-if="props.mark.status === 'upcoming'"
    class="text-sm text-muted-foreground"
    :data-mark="props.mark.status"
    >{{ markLabel(props.mark) }}</span
  >
  <Badge v-else as="span" :variant="variant" :data-mark="props.mark.status">{{
    markLabel(props.mark)
  }}</Badge>
</template>
