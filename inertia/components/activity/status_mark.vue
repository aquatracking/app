<script setup lang="ts">
import { computed } from 'vue'
import { useActivity, type StatusBound } from '~/composables/use_activity'
import { STATUS_COLORS, STATUS_ICONS, type TargetStatus } from '~/composables/use_target_ranges'

/**
 * State of a value or of a group of measures of the activity: colour,
 * icon and label, only when it is to watch or out of limits
 * (docs/features/20-activity.md).
 */
const props = withDefaults(defineProps<{ status: TargetStatus | null; bound?: StatusBound }>(), {
  bound: null,
})

const { markLabel } = useActivity()
const flagged = computed(() =>
  props.status === 'watch' || props.status === 'alert' ? props.status : null
)
</script>

<template>
  <span
    v-if="flagged"
    class="inline-flex items-center gap-1 text-sm font-medium"
    :class="STATUS_COLORS[flagged].text"
    :data-status="flagged"
  >
    <component :is="STATUS_ICONS[flagged]" class="size-3.5 shrink-0" aria-hidden="true" />
    {{ markLabel(flagged, props.bound) }}
  </span>
</template>
