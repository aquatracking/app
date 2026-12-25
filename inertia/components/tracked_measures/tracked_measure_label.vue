<script setup lang="ts">
import { computed } from 'vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import { useSchedule } from '~/composables/use_schedule'
import { useTargetRanges } from '~/composables/use_target_ranges'

/**
 * A tracked measure in the list: its type, what it measures, its target
 * range, then its schedule when it has one
 * (docs/features/14-measure-schedule.md).
 */
const props = defineProps<{ trackedMeasure: Data.TrackedMeasure }>()

const { t } = useI18n()
const { typeLabel } = useMeasures()
const { summary: rangesSummary } = useTargetRanges()
const { summary: scheduleSummary } = useSchedule()

const summary = computed(() =>
  [
    rangesSummary(props.trackedMeasure.targetRange, props.trackedMeasure.measureType) ??
      t('target_ranges.summary.none'),
    scheduleSummary(props.trackedMeasure.schedule),
  ]
    .filter(Boolean)
    .join(' · ')
)
</script>

<template>
  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
    <span class="font-medium">
      {{ typeLabel(props.trackedMeasure.measureType) }}
      <span v-if="props.trackedMeasure.measureType.unit" class="font-normal text-muted-foreground"
        >· {{ props.trackedMeasure.measureType.unit }}</span
      >
    </span>
    <span class="text-sm text-muted-foreground">{{
      t(`measure_types.${props.trackedMeasure.measureType.code}.description`)
    }}</span>
    <span class="text-sm text-muted-foreground">{{ summary }}</span>
  </span>
</template>
