<script setup lang="ts">
import { Badge } from '~/components/ui/badge'
import { type DueMark, useRoutine } from '~/composables/use_routine'

/**
 * The mark of a recurring task or a planned entry
 * (docs/features/15-routine.md, "Marque"): "Overdue" a filled neutral
 * badge, "Today" an outlined one, "In N days" a secondary text without
 * badge. Never the status colours, kept for the target ranges (docs/ui.md).
 */
const props = defineProps<{ mark: DueMark }>()

const { markLabel } = useRoutine()
</script>

<template>
  <Badge
    v-if="props.mark.status === 'overdue'"
    as="span"
    variant="secondary"
    class="text-foreground"
    :data-mark="props.mark.status"
    >{{ markLabel(props.mark) }}</Badge
  >
  <Badge
    v-else-if="props.mark.status === 'today'"
    as="span"
    variant="outline"
    :data-mark="props.mark.status"
    >{{ markLabel(props.mark) }}</Badge
  >
  <span v-else class="text-sm text-muted-foreground" :data-mark="props.mark.status">{{
    markLabel(props.mark)
  }}</span>
</template>
