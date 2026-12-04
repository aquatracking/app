<script setup lang="ts">
import { computed } from 'vue'
import { ChartLine, History } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { Link, useRouter } from '@adonisjs/inertia/vue'
import { useMeasures } from '~/composables/use_measures'
import { STATUS_COLORS, STATUS_ICONS, useTargetRanges } from '~/composables/use_target_ranges'
import ReadingForm from '~/components/measures/reading_form.vue'
import PageHeader from '~/components/page_header.vue'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import { DropdownMenuItem } from '~/components/ui/dropdown-menu'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '~/components/ui/empty'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'
import ReadingActions from '~/components/measures/reading_actions.vue'
import DeleteDeviceMeasureDialog from '~/components/devices/delete_device_measure_dialog.vue'

defineOptions({ layout: AppLayout })

/**
 * History of a vivarium (docs/features/06-measures.md): its readings from
 * the most recent, 20 per page, filtered by type or not. "Edit" opens the
 * reading form over the history (route "measures.edit_reading"), the only
 * way to correct measures. Read-only on an archived vivarium.
 *
 * With a sensor, a "Source" filter shows the measures of the sensors
 * instead, one per line, 50 per page, each with "Delete" alone
 * (docs/features/12-sensors.md#historique-06).
 */
const props = defineProps<{
  vivarium: Data.Vivarium
  readings: { data: Data.Reading[]; metadata: { currentPage: number; lastPage: number } }
  deviceMeasures: {
    data: Data.DeviceMeasure[]
    metadata: { currentPage: number; lastPage: number }
  } | null
  devices: { id: string; name: string }[]
  source: string | null
  measuredTypes: Data.MeasureType[]
  type: string | null
  editedReading: Data.Reading.Variants['forEdit'] | null
  fields: Data.MeasureTypeDefinition[]
}>()

const { t } = useI18n()
const router = useRouter()
const { formatDateTime } = useDates()
const { typeLabel, formatValue } = useMeasures()
const { statusLabel } = useTargetRanges()

/**
 * Values outside the current target range are coloured, with an icon and
 * a label for screen readers (docs/features/10-target-ranges.md). On
 * target, nothing: the history stays quiet.
 */
function flagged(status: Data.Reading['measures'][number]['status']) {
  return status === 'watch' || status === 'alert' ? status : null
}

/**
 * Filter and page kept by the edit and delete forms and the pagination.
 */
const pagination = computed(() => (props.deviceMeasures ?? props.readings).metadata)

const qs = computed(() => {
  const page = pagination.value.currentPage
  return {
    ...(props.source ? { source: props.source } : {}),
    ...(props.type ? { type: props.type } : {}),
    ...(page > 1 ? { page } : {}),
  }
})

/**
 * The chart of the filtered type, which has measures (feature 07).
 */
const chartable = computed(() => props.measuredTypes.some(({ code }) => code === props.type))

/**
 * A new source starts without a type: the type filtered may not have
 * measures from it.
 */
function filter(change: { type?: string; source?: string }) {
  const type = change.source === undefined ? (change.type ?? props.type ?? '') : ''
  const source = change.source ?? props.source ?? ''
  router.get(
    { route: 'measures.index', routeParams: { id: props.vivarium.id } },
    { ...(source ? { source } : {}), ...(type ? { type } : {}) }
  )
}

function closeEdit(open: boolean) {
  if (!open) {
    router.get({ route: 'measures.index', routeParams: { id: props.vivarium.id } }, qs.value, {
      preserveScroll: true,
    })
  }
}
</script>

<template>
  <Head :title="t('measures.title')" />
  <div class="flex flex-col gap-6">
    <PageHeader :title="t('measures.title')">
      <template v-if="props.type && chartable" #menu>
        <DropdownMenuItem as-child>
          <Link route="charts.show" :params="{ id: props.vivarium.id, code: props.type }"
            ><ChartLine />{{ t('measures.chart') }}</Link
          >
        </DropdownMenuItem>
      </template>
    </PageHeader>

    <div
      v-if="props.measuredTypes.length > 0 || props.devices.length > 0"
      class="flex flex-wrap items-center gap-x-4 gap-y-2"
    >
      <label v-if="props.devices.length > 0" class="flex items-center gap-2 text-sm">
        <span class="text-muted-foreground">{{ t('devices.history.source') }}</span>
        <NativeSelect
          id="measure-source"
          :model-value="props.source ?? ''"
          @change="filter({ source: ($event.target as HTMLSelectElement).value })"
        >
          <NativeSelectOption value="">{{ t('devices.history.readings') }}</NativeSelectOption>
          <NativeSelectOption value="devices">{{ t('devices.history.all') }}</NativeSelectOption>
          <NativeSelectOption v-for="device in props.devices" :key="device.id" :value="device.id">
            {{ device.name }}
          </NativeSelectOption>
        </NativeSelect>
      </label>
      <label v-if="props.measuredTypes.length > 0" class="flex items-center gap-2 text-sm">
        <span class="text-muted-foreground">{{ t('measures.filter.label') }}</span>
        <NativeSelect
          id="measure-type"
          :model-value="props.type ?? ''"
          @change="filter({ type: ($event.target as HTMLSelectElement).value })"
        >
          <NativeSelectOption value="">{{ t('measures.filter.all') }}</NativeSelectOption>
          <NativeSelectOption
            v-for="measureType in props.measuredTypes"
            :key="measureType.code"
            :value="measureType.code"
          >
            {{ typeLabel(measureType) }}
          </NativeSelectOption>
        </NativeSelect>
      </label>
    </div>

    <template v-if="props.deviceMeasures">
      <Empty v-if="props.deviceMeasures.data.length === 0" class="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon"><History /></EmptyMedia>
          <EmptyDescription>{{ t('devices.history.empty') }}</EmptyDescription>
        </EmptyHeader>
      </Empty>
      <ol v-else class="divide-y rounded-lg border">
        <li
          v-for="measure in props.deviceMeasures.data"
          :key="measure.id"
          class="flex items-center gap-3 px-4 py-2"
        >
          <div class="grid min-w-0 flex-1 gap-x-4 gap-y-0.5 sm:grid-cols-4 sm:items-center">
            <time :datetime="measure.measuredAt" class="font-medium">{{
              formatDateTime(measure.measuredAt)
            }}</time>
            <span class="text-sm text-muted-foreground">{{ typeLabel(measure.measureType) }}</span>
            <span
              :class="[
                'flex items-center gap-1',
                flagged(measure.status) && STATUS_COLORS[flagged(measure.status)!].text,
              ]"
              :data-status="measure.status ?? undefined"
            >
              <component
                :is="STATUS_ICONS[flagged(measure.status)!]"
                v-if="flagged(measure.status)"
                class="size-4 shrink-0"
                aria-hidden="true"
              />
              <span v-if="flagged(measure.status)" class="sr-only">{{
                t('target_ranges.status_prefix', { status: statusLabel(flagged(measure.status)!) })
              }}</span>
              {{ formatValue(measure.value, measure.measureType.decimals)
              }}<span v-if="measure.measureType.unit" class="text-sm text-muted-foreground"
                >&nbsp;{{ measure.measureType.unit }}</span
              >
            </span>
            <span class="truncate text-sm text-muted-foreground">{{ measure.deviceName }}</span>
          </div>
          <DeleteDeviceMeasureDialog
            v-if="!props.vivarium.isArchived"
            :vivarium-id="props.vivarium.id"
            :measure="measure"
            :qs="qs"
          />
        </li>
      </ol>
    </template>

    <Empty v-else-if="props.readings.data.length === 0" class="border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon"><History /></EmptyMedia>
        <EmptyDescription>{{
          props.type ? t('measures.empty_filtered') : t('measures.empty')
        }}</EmptyDescription>
      </EmptyHeader>
    </Empty>

    <ol v-else class="flex flex-col gap-3">
      <li
        v-for="reading in props.readings.data"
        :key="reading.measuredAt"
        class="flex flex-col gap-3 rounded-lg border p-4"
      >
        <div class="flex items-center justify-between gap-2">
          <time :datetime="reading.measuredAt" class="font-medium">{{
            formatDateTime(reading.measuredAt)
          }}</time>
          <ReadingActions
            v-if="!props.vivarium.isArchived"
            :vivarium="props.vivarium"
            :reading="reading"
            :qs="qs"
            :deletable="!props.type"
          />
        </div>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-6">
          <div v-for="measure in reading.measures" :key="measure.id" class="flex flex-col">
            <dt class="text-sm text-muted-foreground">{{ typeLabel(measure.measureType) }}</dt>
            <dd
              :class="[
                'flex items-center gap-1',
                flagged(measure.status) && STATUS_COLORS[flagged(measure.status)!].text,
              ]"
              :data-status="measure.status ?? undefined"
            >
              <component
                :is="STATUS_ICONS[flagged(measure.status)!]"
                v-if="flagged(measure.status)"
                class="size-4 shrink-0"
                aria-hidden="true"
              />
              <span v-if="flagged(measure.status)" class="sr-only">{{
                t('target_ranges.status_prefix', { status: statusLabel(flagged(measure.status)!) })
              }}</span>
              <Link
                v-if="props.type && !props.vivarium.isArchived"
                route="measures.edit_reading"
                :params="{ id: props.vivarium.id, measuredAt: reading.measuredAt }"
                :qs="qs"
                preserve-scroll
                class="hover:underline"
                >{{ formatValue(measure.value, measure.measureType.decimals) }}</Link
              >
              <template v-else>{{
                formatValue(measure.value, measure.measureType.decimals)
              }}</template>
              <span v-if="measure.measureType.unit" class="text-sm text-muted-foreground"
                >&nbsp;{{ measure.measureType.unit }}</span
              >
            </dd>
          </div>
        </dl>
      </li>
    </ol>

    <nav v-if="pagination.lastPage > 1" class="grid grid-cols-3 items-center gap-2 text-sm">
      <span>
        <Button v-if="pagination.currentPage > 1" variant="outline" size="sm" as-child>
          <Link
            route="measures.index"
            :params="{ id: props.vivarium.id }"
            :qs="{ ...qs, page: pagination.currentPage - 1 }"
            >{{ t('measures.pagination.previous') }}</Link
          >
        </Button>
      </span>
      <span class="text-center text-muted-foreground">{{
        t('measures.pagination.page', {
          page: pagination.currentPage,
          last: pagination.lastPage,
        })
      }}</span>
      <span class="text-right">
        <Button
          v-if="pagination.currentPage < pagination.lastPage"
          variant="outline"
          size="sm"
          as-child
        >
          <Link
            route="measures.index"
            :params="{ id: props.vivarium.id }"
            :qs="{ ...qs, page: pagination.currentPage + 1 }"
            >{{ t('measures.pagination.next') }}</Link
          >
        </Button>
      </span>
    </nav>

    <ResponsiveDialog
      :open="props.editedReading !== null"
      :title="t('measures.reading.edit_title')"
      @update:open="closeEdit"
    >
      <ReadingForm
        v-if="props.editedReading"
        :key="props.editedReading.measuredAt"
        :vivarium="props.vivarium"
        :fields="props.fields"
        :reading="props.editedReading"
        :qs="qs"
        @cancel="closeEdit(false)"
      />
    </ResponsiveDialog>
  </div>
</template>
