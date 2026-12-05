<script setup lang="ts">
import { ref } from 'vue'
import { Trash2 } from '@lucide/vue'
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useMeasures } from '~/composables/use_measures'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '~/components/ui/alert-dialog'

/**
 * Deletion of one measure of a sensor from the history, confirmed
 * (docs/features/12-sensors.md#historique-06): its only action, a value
 * of a sensor is never corrected. Back to the history with the same
 * filters and page.
 */
const props = defineProps<{
  vivariumId: string
  measure: Data.DeviceMeasure
  qs: Record<string, string | number>
}>()

const { t } = useI18n()
const { formatDateTime } = useDates()
const { typeLabel, formatValue } = useMeasures()
const open = ref(false)

function value() {
  const { measureType } = props.measure
  const formatted = formatValue(props.measure.value, measureType.decimals)
  return measureType.unit ? `${formatted} ${measureType.unit}` : formatted
}
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogTrigger as-child>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="
          t('devices.history.actions', {
            type: typeLabel(props.measure.measureType),
            date: formatDateTime(props.measure.measuredAt),
          })
        "
      >
        <Trash2 />
      </Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <Form
        v-slot="{ processing }"
        route="device_measures.destroy"
        :params="{ id: props.vivariumId, measureId: props.measure.id }"
        :qs="props.qs"
        :options="{ preserveScroll: true }"
        class="contents"
        @success="open = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{{
            t('devices.history.delete_title', { date: formatDateTime(props.measure.measuredAt) })
          }}</AlertDialogTitle>
          <AlertDialogDescription class="wrap-anywhere">{{
            t('devices.history.delete_description', {
              type: typeLabel(props.measure.measureType),
              value: value(),
              name: props.measure.deviceName,
            })
          }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('devices.cancel') }}</AlertDialogCancel>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('devices.history.delete') }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
