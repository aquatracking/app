<script setup lang="ts">
import { computed } from 'vue'
import { useActivity, type StatusBound } from '~/composables/use_activity'
import MeasureState from '~/components/measure_state.vue'
import type { TargetStatus } from '~/composables/use_target_ranges'

/**
 * State of a value or of a group of measures of the activity, only when it is to watch or out of limits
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
  <MeasureState v-if="flagged" :state="flagged" text>{{
    markLabel(flagged, props.bound)
  }}</MeasureState>
</template>
