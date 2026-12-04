<script setup lang="ts">
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import { useTargetRanges } from '~/composables/use_target_ranges'

/**
 * A tracked measure in the list: its type, what it measures and its
 * target range.
 */
const props = defineProps<{ trackedMeasure: Data.TrackedMeasure }>()

const { t } = useI18n()
const { typeLabel } = useMeasures()
const { summary } = useTargetRanges()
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
    <span class="text-sm">{{
      summary(props.trackedMeasure.targetRange, props.trackedMeasure.measureType) ??
      t('target_ranges.summary.none')
    }}</span>
  </span>
</template>
