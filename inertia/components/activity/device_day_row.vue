<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import { ChartLine, ChevronRight, Radio, Trash2 } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useMeasures } from '~/composables/use_measures'
import type { DeviceItem } from '~/composables/use_activity'
import StatusMark from '~/components/activity/status_mark.vue'
import DeletePeriodDialog from '~/components/devices/delete_period_dialog.vue'
import DeviceMeasureList from '~/components/activity/device_measure_list.vue'

/**
 * The measures of a parameter by a sensor on a local day
 * (docs/features/20-activity.md): one line, unfolded into its measures or
 * into its hours, which unfold into theirs. The details are loaded on
 * demand ("deviceDay" and "deviceHour" of the page, reloaded alone) and
 * kept here, so that several days can be unfolded together: a prop of the
 * page only holds the last one asked for.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id' | 'isArchived'>
  date: string
  item: DeviceItem
  types: Data.MeasureType[] | null
  qs: Record<string, string>
}>()

const { t } = useI18n()
const { formatTime } = useDates()
const { typeLabel, formatValue } = useMeasures()
const page = usePage<{
  deviceDay?: Data.DeviceDay | null
  deviceHour?: Data.DeviceMeasure[] | null
}>()

/**
 * A detail loaded on demand: the last one received stays shown while it
 * is loaded again. "request" tells the last request from the older ones.
 */
interface Detail<Value> {
  value: Value | null
  state: 'loading' | 'loaded' | 'failed'
  request: number
}

const open = ref(false)
const day = reactive<Detail<Data.DeviceDay>>({ value: null, state: 'loading', request: 0 })
const hours = reactive(new Map<string, Detail<Data.DeviceMeasure[]>>())
const deletingPeriod = ref(false)

const panelId = computed(
  () => `device-day-${props.date}-${props.item.device.id}-${props.item.measureType.code}`
)

/**
 * All the parameters the page knows, that of the day included.
 */
const periodTypes = computed(() => {
  const types = props.types ?? []
  return types.some(({ code }) => code === props.item.measureType.code)
    ? types
    : [...types, props.item.measureType]
})

function load<Value>(
  detail: Detail<Value>,
  prop: 'deviceDay' | 'deviceHour',
  data: Record<string, string>,
  received: () => Value | null
) {
  const request = ++detail.request
  detail.state = 'loading'
  router.reload({
    only: [prop],
    data: {
      detailDate: props.date,
      detailDevice: props.item.device.id,
      detailType: props.item.measureType.code,
      ...data,
    },
    preserveUrl: true,
    onSuccess: () => {
      if (request !== detail.request) return
      detail.value = received()
      detail.state = 'loaded'
    },
    onFinish: () => {
      if (request === detail.request && detail.state === 'loading') detail.state = 'failed'
    },
  })
}

function loadDay() {
  load(day, 'deviceDay', {}, () => page.props.deviceDay ?? null)
}

function loadHour(startsAt: string) {
  if (!hours.has(startsAt)) hours.set(startsAt, { value: null, state: 'loading', request: 0 })
  load(
    hours.get(startsAt)!,
    'deviceHour',
    { detailHour: startsAt },
    () => page.props.deviceHour ?? null
  )
}

function toggle() {
  open.value = !open.value
  if (open.value) loadDay()
  else hours.clear()
}

function toggleHour(startsAt: string) {
  if (!hours.delete(startsAt)) loadHour(startsAt)
}

/**
 * A deletion leaves the day unfolded, and its hours too: what changed is
 * loaded again. An hour without measures left, or a day that now shows its
 * measures, has nothing to unfold.
 */
watch(
  () => JSON.stringify(props.item),
  () => {
    if (open.value) loadDay()
  }
)
watch(
  () => day.value,
  (detail) => {
    for (const startsAt of [...hours.keys()]) {
      if (detail?.hours?.some((hour) => hour.startsAt === startsAt)) loadHour(startsAt)
      else hours.delete(startsAt)
    }
  }
)

/**
 * "19,4 à 25,1 °C", or a single value when both are the same.
 */
function rangeLabel({ min, max }: { min: number; max: number }) {
  const { unit, decimals } = props.item.measureType
  const range =
    min === max
      ? formatValue(min, decimals)
      : t('activity.device.range', {
          min: formatValue(min, decimals),
          max: formatValue(max, decimals),
        })
  return unit ? `${range}\u00A0${unit}` : range
}

function hourLabel(hour: { startsAt: string; offset: string | null }) {
  const time = formatTime(hour.startsAt)
  return hour.offset ? `${time} (${hour.offset})` : time
}
</script>

<template>
  <li :data-device-day="panelId">
    <button
      type="button"
      class="flex w-full items-start gap-3 rounded-lg px-4 py-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
      :aria-expanded="open"
      :aria-controls="open ? panelId : undefined"
      @click="toggle"
    >
      <Radio class="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span class="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5">
        <span class="flex min-w-0 flex-col">
          <span class="font-medium">{{ typeLabel(props.item.measureType) }}</span>
          <span class="text-sm wrap-anywhere text-muted-foreground"
            >{{ props.item.device.name }} ·
            {{ t('activity.device.measures', { count: props.item.count }) }}</span
          >
          <StatusMark :status="props.item.status" :bound="props.item.bound" />
        </span>
        <span class="flex flex-wrap items-baseline gap-x-3">
          <span class="font-medium tabular-nums">{{ rangeLabel(props.item) }}</span>
          <span
            v-if="props.item.min !== props.item.max"
            class="text-sm text-muted-foreground tabular-nums"
            >{{
              t('activity.device.average', {
                value: formatValue(props.item.average, props.item.measureType.decimals),
              })
            }}</span
          >
        </span>
      </span>
      <ChevronRight
        class="mt-1 size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none"
        :class="{ 'rotate-90': open }"
        aria-hidden="true"
      />
    </button>

    <div
      v-if="open"
      :id="panelId"
      class="flex flex-col gap-3 border-t bg-muted/40 px-4 py-3 md:pl-11"
      :aria-busy="day.state === 'loading'"
    >
      <div v-if="day.state === 'failed'" class="flex flex-wrap items-center gap-3 text-sm">
        <span role="alert">{{ t('activity.device.failed') }}</span>
        <Button type="button" variant="outline" size="sm" @click="loadDay">{{
          t('activity.device.retry')
        }}</Button>
      </div>
      <p
        v-else-if="!day.value"
        class="text-sm text-muted-foreground"
        role="status"
        aria-live="polite"
      >
        {{ day.state === 'loading' ? t('activity.device.loading') : t('activity.device.none') }}
      </p>
      <template v-if="day.value">
        <div class="-mx-2.5 flex flex-wrap gap-1">
          <Button variant="ghost" size="sm" as-child>
            <Link
              route="charts.show"
              :params="{ id: props.vivarium.id, code: props.item.measureType.code }"
              :qs="{ range: day.value.chartRange }"
              ><ChartLine />{{ t('activity.device.chart') }}</Link
            >
          </Button>
          <Button
            v-if="!props.vivarium.isArchived"
            type="button"
            variant="ghost"
            size="sm"
            @click="deletingPeriod = true"
            ><Trash2 />{{ t('activity.device.delete_period') }}</Button
          >
        </div>

        <DeviceMeasureList
          v-if="day.value.measures"
          :vivarium="props.vivarium"
          :measures="day.value.measures"
          :qs="props.qs"
        />
        <ul v-else-if="day.value.hours" class="flex flex-col divide-y">
          <li v-for="hour in day.value.hours" :key="hour.startsAt">
            <button
              type="button"
              class="flex min-h-10 w-full items-center gap-3 rounded-sm py-1.5 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              :aria-expanded="hours.has(hour.startsAt)"
              :aria-controls="hours.has(hour.startsAt) ? `${panelId}-${hour.startsAt}` : undefined"
              @click="toggleHour(hour.startsAt)"
            >
              <span class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <time :datetime="hour.startsAt" class="min-w-12 tabular-nums">{{
                  hourLabel(hour)
                }}</time>
                <span class="font-medium tabular-nums">{{ rangeLabel(hour) }}</span>
                <span class="text-muted-foreground">{{
                  t('activity.device.measures', { count: hour.count })
                }}</span>
                <StatusMark :status="hour.status" :bound="hour.bound" />
              </span>
              <ChevronRight
                class="size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none"
                :class="{ 'rotate-90': hours.has(hour.startsAt) }"
                aria-hidden="true"
              />
            </button>
            <div
              v-if="hours.has(hour.startsAt)"
              :id="`${panelId}-${hour.startsAt}`"
              class="pb-2 pl-4"
              :aria-busy="hours.get(hour.startsAt)!.state === 'loading'"
            >
              <div
                v-if="hours.get(hour.startsAt)!.state === 'failed'"
                class="flex flex-wrap items-center gap-3 text-sm"
              >
                <span role="alert">{{ t('activity.device.failed') }}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  @click="loadHour(hour.startsAt)"
                  >{{ t('activity.device.retry') }}</Button
                >
              </div>
              <DeviceMeasureList
                v-if="hours.get(hour.startsAt)!.value?.length"
                :vivarium="props.vivarium"
                :measures="hours.get(hour.startsAt)!.value!"
                :qs="props.qs"
              />
              <p
                v-else-if="hours.get(hour.startsAt)!.state !== 'failed'"
                class="text-sm text-muted-foreground"
                role="status"
                aria-live="polite"
              >
                {{
                  hours.get(hour.startsAt)!.state === 'loading'
                    ? t('activity.device.loading')
                    : t('activity.device.none')
                }}
              </p>
            </div>
          </li>
        </ul>
      </template>
    </div>

    <DeletePeriodDialog
      v-if="deletingPeriod && day.value"
      v-model:open="deletingPeriod"
      :vivarium-id="props.vivarium.id"
      :device="props.item.device"
      :types="periodTypes"
      :initial="{ ...day.value.period, type: props.item.measureType.code }"
      :qs="props.qs"
    />
  </li>
</template>
