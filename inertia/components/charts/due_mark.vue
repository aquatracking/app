<script setup lang="ts">
import { Badge } from '~/components/ui/badge'
import { DUE_ICONS, useSchedule, type DueStatus } from '~/composables/use_schedule'

/**
 * Mark of the level of a tracked measure, on its tile and beside the
 * title of its chart (docs/features/14-measure-schedule.md): an icon and
 * a label in a neutral badge, in outline when it is to measure, filled
 * when its last value is stale. Neither the status colours, kept for the
 * target ranges, nor the accent (docs/ui.md).
 */
const props = defineProps<{ status: DueStatus }>()

const { dueLabel } = useSchedule()
</script>

<template>
  <Badge
    as="span"
    :variant="props.status === 'stale' ? 'secondary' : 'outline'"
    :class="props.status === 'stale' ? 'text-foreground' : 'text-muted-foreground'"
    :data-due-status="props.status"
  >
    <component :is="DUE_ICONS[props.status]" aria-hidden="true" />
    {{ dueLabel(props.status) }}
  </Badge>
</template>
