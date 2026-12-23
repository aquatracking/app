<script setup lang="ts">
import type { Data } from '@generated/data'
import { useDates } from '~/composables/use_dates'
import { useMeasures } from '~/composables/use_measures'
import StatusMark from '~/components/activity/status_mark.vue'
import DeleteDeviceMeasureDialog from '~/components/devices/delete_device_measure_dialog.vue'

/**
 * Measures of a sensor, those of an unfolded day or of one of its hours
 * (docs/features/20-activity.md): time, value, state and "Delete", their
 * only action.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id' | 'isArchived'>
  measures: Data.DeviceMeasure[]
  qs: Record<string, string>
}>()

const { formatTime } = useDates()
const { formatValue } = useMeasures()
</script>

<template>
  <ul class="grid gap-x-8 md:grid-cols-2">
    <li
      v-for="measure in props.measures"
      :key="measure.id"
      class="flex min-h-11 items-center gap-3 text-sm"
    >
      <time :datetime="measure.measuredAt" class="min-w-12 text-muted-foreground tabular-nums">{{
        formatTime(measure.measuredAt)
      }}</time>
      <span class="font-medium tabular-nums"
        >{{ formatValue(measure.value, measure.measureType.decimals)
        }}<template v-if="measure.measureType.unit"
          >&nbsp;{{ measure.measureType.unit }}</template
        ></span
      >
      <StatusMark :status="measure.status" />
      <span v-if="!props.vivarium.isArchived" class="ml-auto">
        <DeleteDeviceMeasureDialog
          :vivarium-id="props.vivarium.id"
          :measure="measure"
          :qs="props.qs"
        />
      </span>
    </li>
  </ul>
</template>
