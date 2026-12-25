<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Head, usePage } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Card } from '~/components/ui/card'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { Link, useRouter } from '@adonisjs/inertia/vue'
import { useMeasures } from '~/composables/use_measures'
import { useLiveUpdates } from '~/composables/use_live_updates'
import { Alert, AlertDescription } from '~/components/ui/alert'
import VariationLabel from '~/components/charts/variation_label.vue'
import MeasureSourceIcon from '~/components/charts/measure_source_icon.vue'
import MeasureState from '~/components/measure_state.vue'
import AddButton from '~/components/add_button.vue'
import { urlFor } from '~/client'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'
import { ChartLine, SlidersHorizontal } from '@lucide/vue'
import LinkTabs from '~/components/link_tabs.vue'
import PageHeader from '~/components/page_header.vue'
import { DropdownMenuItem } from '~/components/ui/dropdown-menu'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '~/components/ui/empty'
import { CurveType, PlotlineLineStylePresets } from '@unovis/ts'
import { useTargetRanges } from '~/composables/use_target_ranges'
import {
  VisArea,
  VisAxis,
  VisLine,
  VisPlotband,
  VisPlotline,
  VisScatter,
  VisXYContainer,
} from '@unovis/vue'
import {
  ChartContainer,
  ChartCrosshair,
  ChartTooltip,
  type ChartConfig,
} from '~/components/ui/chart'

defineOptions({ layout: AppLayout })

/**
 * Chart of a measure type of a vivarium (docs/features/07-charts.md):
 * its values over a range on a real time axis, in the time zone of the
 * user, the min–max band of the intervals when the series is aggregated,
 * and the statistics of the range. The value axis, computed by the server,
 * spans at least the minimum span of the type and covers the target
 * range, drawn as a band, with the alert limits as dashed lines when they
 * fall within the axis (docs/features/10-target-ranges.md). With the last
 * value, its status then the mark of the level of the tracked measure
 * (docs/features/14-measure-schedule.md), which stay on a range without
 * any measure. Also for a type no longer tracked, without any range nor
 * level.
 *
 * The list of the parameters stands as the title (docs/ui.md).
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  measureType: Data.MeasureType.Variants['withDecimals']
  trackedTypes: Data.MeasureType[]
  ranges: string[]
  series: Data.MeasureSeries
}>()

const { t } = useI18n()
const page = usePage()
const router = useRouter()
const { formatDateTime } = useDates()
const { typeLabel, formatValue } = useMeasures()
const { boundsLabel } = useTargetRanges()

/**
 * The series follows the measures of the vivarium, in the range shown,
 * the "Completes" field its log and routine
 * (docs/features/16-live-updates.md). Not on an archived vivarium.
 */
useLiveUpdates({
  vivariumId: () => props.vivarium.id,
  enabled: () => !props.vivarium.isArchived,
  props: (topics) => (topics.has('measures') ? ['series'] : []),
})

/**
 * Status of the last value of the type then level of the tracked measure,
 * whatever the range (docs/features/10-target-ranges.md).
 */
const states = computed(() =>
  [props.series.status, props.series.dueStatus].filter((state) => state !== null)
)

/**
 * Points shown with a marker below this number.
 */
const MAX_MARKED_POINTS = 100

const isTracked = computed(() =>
  props.trackedTypes.some(({ code }) => code === props.measureType.code)
)
const navigation = computed(() =>
  isTracked.value ? props.trackedTypes : [...props.trackedTypes, props.measureType]
)

const rangeTabs = computed(() =>
  props.ranges.map((range) => ({
    label: t(`charts.ranges.${range}`),
    shortLabel: t(`charts.ranges_short.${range}`),
    href: urlFor(
      'charts.show',
      { id: props.vivarium.id, code: props.measureType.code },
      { qs: { range } }
    ),
    current: range === props.series.range,
  }))
)

interface Row {
  x: number
  value: number
  min?: number
  max?: number
  end?: number
  count?: number
}

const aggregated = computed(() => props.series.bins.length > 0)
const rows = computed<Row[]>(() =>
  aggregated.value
    ? props.series.bins.map((bin) => ({
        x: new Date(bin.start).getTime(),
        value: bin.average,
        min: bin.min,
        max: bin.max,
        end: new Date(bin.end).getTime(),
        count: bin.count,
      }))
    : props.series.points.map((point) => ({
        x: new Date(point.measuredAt).getTime(),
        value: point.value,
      }))
)
const xDomain = computed<[number, number]>(() => [
  new Date(props.series.start).getTime(),
  new Date(props.series.end).getTime(),
])

const chartConfig = computed<ChartConfig>(() => ({
  value: { label: typeLabel(props.measureType), color: 'var(--primary)' },
}))

/**
 * Unovis draws in the browser only: the chart is rendered once mounted,
 * so that SSR and hydration match.
 */
const mounted = ref(false)
onMounted(() => (mounted.value = true))

/**
 * The target range band, open on a side without bound: it then reaches
 * the edge of the axis.
 */
const targetBand = computed(() => {
  const range = props.series.targetRange
  const axis = props.series.valueAxis
  if (!range || !axis || (range.targetMin === null && range.targetMax === null)) {
    return null
  }
  return { from: range.targetMin ?? axis[0], to: range.targetMax ?? axis[1] }
})

/**
 * The alert limits within the value axis: beyond it, no measure reaches
 * them.
 */
const alertLines = computed(() => {
  const range = props.series.targetRange
  const axis = props.series.valueAxis
  if (!range || !axis) {
    return []
  }
  /**
   * Keyed by their name: the two limits may be equal.
   */
  return (['alertMin', 'alertMax'] as const)
    .map((name) => ({ name, value: range[name] }))
    .filter(
      (line): line is { name: 'alertMin' | 'alertMax'; value: number } =>
        line.value !== null && line.value >= axis[0] && line.value <= axis[1]
    )
})

/**
 * "Plage cible : 25–26 °C" and "Limites d'alerte : 24 et 28 °C", each null
 * without any bound. The limits out of the value axis are named too.
 */
const rangeCaptions = computed(() => {
  const range = props.series.targetRange
  if (!range) {
    return { target: null, alert: null }
  }
  const { decimals, unit } = props.measureType
  const withUnit = (label: string) => (unit ? `${label} ${unit}` : label)
  const target = boundsLabel(range.targetMin, range.targetMax, decimals)
  const alert = boundsLabel(range.alertMin, range.alertMax, decimals)
  return {
    target: target && t('target_ranges.caption.target', { range: withUnit(target) }),
    alert: alert && t('target_ranges.caption.alert', { range: withUnit(alert) }),
  }
})

const x = (row: Row) => row.x
const y = (row: Row) => row.value

function value(number: number) {
  const unit = props.measureType.unit ? ` ${props.measureType.unit}` : ''
  return `${formatValue(number, props.measureType.decimals)}${unit}`
}

const statistics = computed(() => {
  const stats = props.series.stats
  return stats
    ? [
        { name: 'min', value: value(stats.min) },
        { name: 'max', value: value(stats.max) },
        { name: 'average', value: value(stats.average) },
        { name: 'count', value: stats.count },
      ]
    : []
})

const DAY_MS = 24 * 3600 * 1000

/**
 * Up to this span, the time axis shows hours rather than days.
 */
const MAX_HOURS_SPAN = 2 * DAY_MS

/**
 * Up to this span, the time axis shows days rather than months.
 */
const MAX_DAYS_SPAN = 62 * DAY_MS

/**
 * Local hour and minute of an instant in the time zone of the user.
 */
function localTime(instant: number) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: page.props.timezone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(instant)
  const part = (type: string) => Number(parts.find((item) => item.type === type)!.value)
  return { hour: part('hour'), minute: part('minute') }
}

function isMidnight(tick: number | Date) {
  const { hour, minute } = localTime(Number(tick))
  return hour === 0 && minute === 0
}

const QUARTER_MS = 15 * 60 * 1000

/**
 * On spans of hours, ticks on round local hours (every 4 hours up to a
 * day and a few hours, every 12 hours beyond), so that a midnight shows
 * its day. Looked for every quarter of an hour, for the time zones
 * shifted by half an hour. Beyond, the ticks of the chart.
 */
const tickValues = computed(() => {
  const [from, to] = xDomain.value
  if (to - from > MAX_HOURS_SPAN) {
    return undefined
  }
  const step = to - from <= 26 * 3600 * 1000 ? 4 : 12
  const ticks: number[] = []
  for (
    let instant = Math.ceil(from / QUARTER_MS) * QUARTER_MS;
    instant <= to;
    instant += QUARTER_MS
  ) {
    const { hour, minute } = localTime(instant)
    if (minute === 0 && hour % step === 0) {
      ticks.push(instant)
    }
  }
  return ticks
})

/**
 * Labels of the time axis, in the time zone of the user: hours on the
 * shortest spans (the day on a midnight), days on short spans, months
 * beyond.
 */
function formatTick(tick: number | Date) {
  const span = xDomain.value[1] - xDomain.value[0]
  const parts: Intl.DateTimeFormatOptions =
    span <= MAX_HOURS_SPAN && !isMidnight(tick)
      ? { hour: '2-digit', minute: '2-digit' }
      : span <= MAX_DAYS_SPAN
        ? { day: 'numeric', month: 'short' }
        : { month: 'short', year: 'numeric' }
  return new Intl.DateTimeFormat(page.props.locale, {
    timeZone: page.props.timezone,
    ...parts,
  }).format(tick)
}

function escape(text: string) {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

/**
 * The interval of an aggregated point: its day(s), or its start and end.
 */
function intervalLabel(row: Row) {
  const days = props.series.interval?.unit === 'day'
  return new Intl.DateTimeFormat(page.props.locale, {
    dateStyle: 'medium',
    ...(days ? {} : { timeStyle: 'short' }),
    timeZone: page.props.timezone,
  }).formatRange(row.x, days ? row.end! - 1 : row.end!)
}

function tooltip(row: Row) {
  const lines = aggregated.value
    ? [
        `<div class="font-medium">${escape(intervalLabel(row))}</div>`,
        `<div class="font-mono font-medium tabular-nums">${escape(t('charts.tooltip.average', { value: value(row.value) }))}</div>`,
        `<div class="text-muted-foreground">${escape(t('charts.tooltip.range', { min: formatValue(row.min!, props.measureType.decimals), max: value(row.max!) }))}</div>`,
        `<div class="text-muted-foreground">${escape(t('charts.tooltip.count', { count: row.count }))}</div>`,
      ]
    : [
        `<div class="font-medium">${escape(formatDateTime(new Date(row.x).toISOString()))}</div>`,
        `<div class="font-mono font-medium tabular-nums">${escape(value(row.value))}</div>`,
      ]
  return `<div class="grid min-w-32 gap-1 rounded-lg border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-popover">${lines.join('')}</div>`
}

/**
 * The page keeps its state, so that the focus stays on the list.
 */
function changeType(event: Event) {
  const code = (event.target as HTMLSelectElement).value
  router.get(
    { route: 'charts.show', routeParams: { id: props.vivarium.id, code } },
    { range: props.series.range },
    { preserveState: true, preserveScroll: true }
  )
}
</script>

<template>
  <Head :title="typeLabel(props.measureType)" />
  <div class="flex flex-col gap-6">
    <PageHeader
      :title="typeLabel(props.measureType)"
      :parent="{
        label: t('navigation.sections.dashboard'),
        href: urlFor('vivariums.show', { id: props.vivarium.id }),
      }"
    >
      <template v-if="navigation.length > 1" #title>
        <NativeSelect
          id="measure-type"
          class="w-full md:w-90 [&_select]:truncate [&_select]:text-xl [&_select]:font-semibold"
          :model-value="props.measureType.code"
          :aria-label="t('charts.parameter')"
          @change="changeType"
        >
          <NativeSelectOption
            v-for="navigationType in navigation"
            :key="navigationType.code"
            :value="navigationType.code"
          >
            {{ typeLabel(navigationType) }}
          </NativeSelectOption>
        </NativeSelect>
      </template>
      <template v-if="!props.vivarium.isArchived" #actions><AddButton /></template>
      <template v-if="isTracked && props.vivarium.isOwner && !props.vivarium.isArchived" #menu>
        <DropdownMenuItem as-child>
          <Link
            route="tracked_measures.index"
            :params="{ id: props.vivarium.id }"
            :qs="{ edit: props.measureType.code }"
          >
            <SlidersHorizontal />{{ t('target_ranges.edit') }}
          </Link>
        </DropdownMenuItem>
      </template>
    </PageHeader>

    <Alert v-if="!isTracked">
      <AlertDescription>{{ t('charts.no_longer_tracked') }}</AlertDescription>
    </Alert>

    <LinkTabs :label="t('charts.ranges.label')" :tabs="rangeTabs" same-page />

    <Empty v-if="props.series.stats === null">
      <EmptyHeader>
        <EmptyMedia><ChartLine /></EmptyMedia>
        <EmptyTitle>{{ t('charts.empty') }}</EmptyTitle>
        <EmptyDescription v-if="!props.vivarium.isArchived">{{
          t('charts.empty_hint')
        }}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent v-if="states.length > 0">
        <p v-if="props.series.status" class="text-muted-foreground">{{ t('charts.stats.last') }}</p>
        <div class="flex flex-wrap justify-center gap-1" data-states>
          <MeasureState v-for="state in states" :key="state" :state="state" />
        </div>
      </EmptyContent>
    </Empty>

    <div v-else class="grid gap-x-7 gap-y-6 lg:grid-cols-[minmax(0,1fr)_18.75rem]">
      <Card class="min-w-0 gap-4 px-4 text-base">
        <ChartContainer :config="chartConfig" class="aspect-auto h-67.5 w-full lg:h-95" cursor>
          <VisXYContainer
            v-if="mounted"
            :key="`${props.measureType.code}-${props.series.range}`"
            :data="rows"
            :x-domain="xDomain"
            :y-domain="props.series.valueAxis ?? undefined"
            :margin="{ top: 8, right: 8, bottom: 0, left: 0 }"
          >
            <VisPlotband
              v-if="targetBand"
              :from="targetBand.from"
              :to="targetBand.to"
              color="var(--band)"
            />
            <VisPlotline
              v-for="line in alertLines"
              :key="line.name"
              :value="line.value"
              color="var(--status-alert)"
              :line-width="1"
              :line-style="PlotlineLineStylePresets.Dash"
            />
            <VisArea
              v-if="aggregated"
              :x="x"
              :y="(row: Row) => row.max! - row.min!"
              :baseline="(row: Row) => row.min!"
              :curve-type="CurveType.Linear"
              color="var(--color-value)"
              :opacity="0.3"
            />
            <VisLine :x="x" :y="y" :curve-type="CurveType.Linear" color="var(--color-value)" />
            <VisScatter
              v-if="rows.length < MAX_MARKED_POINTS"
              :x="x"
              :y="y"
              :size="6"
              color="var(--color-value)"
            />
            <VisAxis
              type="x"
              :tick-format="formatTick"
              :tick-values="tickValues"
              :num-ticks="5"
              :grid-line="false"
            />
            <VisAxis
              type="y"
              :tick-format="(tick: number) => formatValue(tick, props.measureType.decimals)"
              :num-ticks="4"
            />
            <ChartTooltip />
            <!-- A swipe on the chart keeps scrolling the page on a touch screen.
                 v-bind: Unovis loses the value of a hyphenated attribute. -->
            <ChartCrosshair
              :template="tooltip"
              color="var(--color-value)"
              v-bind="{ followTouchMove: false }"
            />
          </VisXYContainer>
        </ChartContainer>
        <ul
          v-if="aggregated || rangeCaptions.target || rangeCaptions.alert"
          class="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground"
          data-legend
        >
          <template v-if="aggregated">
            <li class="flex items-center gap-2">
              <span class="h-0.5 w-5 shrink-0 bg-primary" aria-hidden="true" />
              {{ t('charts.legend.average') }}
            </li>
            <li class="flex items-center gap-2">
              <span class="h-3 w-5 shrink-0 bg-primary/30" aria-hidden="true" />
              {{ t('charts.legend.band') }}
            </li>
          </template>
          <li v-if="rangeCaptions.target" class="flex items-center gap-2">
            <span class="h-3 w-5 shrink-0 border bg-band" aria-hidden="true" />
            {{ rangeCaptions.target }}
          </li>
          <li v-if="rangeCaptions.alert" class="flex items-center gap-2">
            <span
              class="w-5 shrink-0 border-t border-dashed border-status-alert"
              aria-hidden="true"
            />
            {{ rangeCaptions.alert }}
          </li>
        </ul>
        <p v-if="aggregated && props.series.interval" class="text-sm text-muted-foreground">
          {{
            t('charts.aggregated', {
              count: props.series.stats.count,
              unit: props.series.interval.unit,
              size: props.series.interval.size,
            })
          }}
        </p>
      </Card>

      <Card class="gap-0 py-0 text-base">
        <h2 class="sr-only">{{ t('charts.stats.title') }}</h2>
        <dl class="divide-y">
          <div class="flex flex-col gap-2 p-4">
            <dt class="text-sm text-muted-foreground">{{ t('charts.stats.last') }}</dt>
            <dd class="flex flex-wrap items-baseline gap-x-2">
              <span class="text-4xl font-semibold tracking-tight tabular-nums">{{
                formatValue(props.series.stats.last.value, props.measureType.decimals)
              }}</span>
              <span v-if="props.measureType.unit" class="text-lg text-muted-foreground">{{
                props.measureType.unit
              }}</span>
            </dd>
            <dd v-if="states.length > 0" class="flex flex-wrap gap-1" data-states>
              <MeasureState v-for="state in states" :key="state" :state="state" />
            </dd>
            <dd class="text-sm text-muted-foreground">
              {{ formatDateTime(props.series.stats.last.measuredAt) }}
              <MeasureSourceIcon :source="props.series.stats.lastSource" focusable />
            </dd>
          </div>
          <div
            v-for="statistic in statistics"
            :key="statistic.name"
            class="flex items-baseline justify-between gap-4 px-4 py-2.5"
          >
            <dt class="text-muted-foreground">{{ t(`charts.stats.${statistic.name}`) }}</dt>
            <dd class="shrink-0 font-semibold tabular-nums">{{ statistic.value }}</dd>
          </div>
          <div
            v-if="props.series.stats.largestVariation"
            class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5"
          >
            <dt class="text-muted-foreground">{{ t('charts.stats.largest_variation') }}</dt>
            <dd class="font-semibold">
              <VariationLabel
                :value="props.series.stats.largestVariation.delta"
                :decimals="props.measureType.decimals"
              />
            </dd>
            <dd class="w-full text-right text-sm text-muted-foreground">
              {{
                t('charts.stats.variation_dates', {
                  from: formatDateTime(props.series.stats.largestVariation.from.measuredAt),
                  to: formatDateTime(props.series.stats.largestVariation.to.measuredAt),
                })
              }}
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  </div>
</template>
