<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Head, usePage } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { Link, useRouter } from '@adonisjs/inertia/vue'
import { useMeasures } from '~/composables/use_measures'
import { logFormLiveProps, useLiveUpdates } from '~/composables/use_live_updates'
import { Alert, AlertDescription } from '~/components/ui/alert'
import VariationLabel from '~/components/charts/variation_label.vue'
import MeasureSourceIcon from '~/components/charts/measure_source_icon.vue'
import DueMark from '~/components/charts/due_mark.vue'
import AddDialog from '~/components/log_entries/add_dialog.vue'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'
import { ChartLine, SlidersHorizontal } from '@lucide/vue'
import PageHeader from '~/components/page_header.vue'
import { DropdownMenuItem } from '~/components/ui/dropdown-menu'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '~/components/ui/empty'
import { CurveType, PlotlineLineStylePresets } from '@unovis/ts'
import { Badge } from '~/components/ui/badge'
import { STATUS_COLORS, STATUS_ICONS, useTargetRanges } from '~/composables/use_target_ranges'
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
 * fall within the axis (docs/features/10-target-ranges.md). Beside the
 * title, the status of the last value then the mark of the level of the
 * tracked measure (docs/features/14-measure-schedule.md). Also for a
 * type no longer tracked, without any range nor level.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  measureType: Data.MeasureType.Variants['withDecimals']
  trackedTypes: Data.MeasureType[]
  ranges: string[]
  series: Data.MeasureSeries
  readingFields: Data.MeasureTypeDefinition[]
  logCategories: Data.LogCategory[]
  doseUnits: string[]
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
  /**
   * Options of the "Completes" field of the form of a log entry, read by
   * it from the page (docs/features/15-routine.md).
   */
  recurringTaskOptions: Data.RecurringTask.Variants['forOption'][]
  plannedEntryOptions: Data.PlannedEntry.Variants['forOption'][]
  /**
   * Options of the "Inhabitant" field of the form of a log entry
   * (docs/features/17-population.md).
   */
  inhabitantOptions: Data.Inhabitant.Variants['forOption'][]
}>()

const { t } = useI18n()
const page = usePage()
const router = useRouter()
const { formatDateTime } = useDates()
const { typeLabel, formatValue } = useMeasures()
const { boundsLabel, statusLabel } = useTargetRanges()

/**
 * The series follows the measures of the vivarium, in the range shown,
 * the "Completes" field its log and routine
 * (docs/features/16-live-updates.md). Not on an archived vivarium.
 */
useLiveUpdates({
  vivariumId: () => props.vivarium.id,
  enabled: () => !props.vivarium.isArchived,
  props: (topics) => [
    ...(topics.has('measures') ? ['series'] : []),
    ...logFormLiveProps(topics, props),
  ],
})

/**
 * Status of the last value of the type, whatever the range, beside the
 * title (docs/features/10-target-ranges.md).
 */
const lastStatus = computed(() => props.series.status)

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
 * "Plage cible : 25–26 °C · limites d'alerte : 24 et 28 °C", null without
 * any bound.
 */
const rangeCaption = computed(() => {
  const range = props.series.targetRange
  if (!range) {
    return null
  }
  const { decimals, unit } = props.measureType
  const withUnit = (label: string) => (unit ? `${label} ${unit}` : label)
  const target = boundsLabel(range.targetMin, range.targetMax, decimals)
  const alert = boundsLabel(range.alertMin, range.alertMax, decimals)
  const parts = [
    target && t('target_ranges.caption.target', { range: withUnit(target) }),
    alert && t('target_ranges.caption.alert', { range: withUnit(alert) }),
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
})

const x = (row: Row) => row.x
const y = (row: Row) => row.value

function value(number: number) {
  const unit = props.measureType.unit ? ` ${props.measureType.unit}` : ''
  return `${formatValue(number, props.measureType.decimals)}${unit}`
}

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
  return `<div class="grid min-w-32 gap-1 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">${lines.join('')}</div>`
}

function changeType(event: Event) {
  const code = (event.target as HTMLSelectElement).value
  router.get(
    { route: 'charts.show', routeParams: { id: props.vivarium.id, code } },
    { range: props.series.range }
  )
}
</script>

<template>
  <Head :title="typeLabel(props.measureType)" />
  <!-- On mobile, room for the floating "Add" button at the end of the page -->
  <div class="flex flex-col gap-6" :class="{ 'pb-16 md:pb-0': !props.vivarium.isArchived }">
    <PageHeader :title="typeLabel(props.measureType)">
      <!-- One group: for lack of room, both go below the title together -->
      <template v-if="lastStatus || props.series.dueStatus" #badge>
        <span class="inline-flex items-center gap-1">
          <Badge
            v-if="lastStatus"
            :class="STATUS_COLORS[lastStatus].badge"
            :data-status="lastStatus"
          >
            <component :is="STATUS_ICONS[lastStatus]" aria-hidden="true" />
            {{ statusLabel(lastStatus) }}
          </Badge>
          <DueMark v-if="props.series.dueStatus" :status="props.series.dueStatus" />
        </span>
      </template>
      <template v-if="!props.vivarium.isArchived" #actions>
        <AddDialog
          :vivarium="props.vivarium"
          :reading-fields="props.readingFields"
          :categories="props.logCategories"
          :dose-units="props.doseUnits"
          :product-suggestions="props.productSuggestions"
          :task-suggestions="props.taskSuggestions"
        />
      </template>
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

    <div class="flex flex-wrap items-center justify-between gap-3">
      <nav :aria-label="t('charts.ranges.label')" class="flex flex-wrap gap-1">
        <Button
          v-for="range in props.ranges"
          :key="range"
          :variant="range === props.series.range ? 'default' : 'outline'"
          size="sm"
          as-child
        >
          <Link
            route="charts.show"
            :params="{ id: props.vivarium.id, code: props.measureType.code }"
            :qs="{ range }"
            preserve-scroll
            >{{ t(`charts.ranges.${range}`) }}</Link
          >
        </Button>
      </nav>
      <label v-if="navigation.length > 1" class="flex items-center gap-2 text-sm">
        <span class="text-muted-foreground">{{ t('charts.parameter') }}</span>
        <NativeSelect id="measure-type" :model-value="props.measureType.code" @change="changeType">
          <NativeSelectOption
            v-for="navigationType in navigation"
            :key="navigationType.code"
            :value="navigationType.code"
          >
            {{ typeLabel(navigationType) }}
          </NativeSelectOption>
        </NativeSelect>
      </label>
    </div>

    <Empty v-if="props.series.stats === null" class="border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon"><ChartLine /></EmptyMedia>
        <EmptyTitle>{{ t('charts.empty') }}</EmptyTitle>
        <EmptyDescription v-if="!props.vivarium.isArchived">{{
          t('charts.empty_hint')
        }}</EmptyDescription>
      </EmptyHeader>
    </Empty>

    <template v-else>
      <section class="flex flex-col gap-2">
        <ChartContainer :config="chartConfig" class="aspect-auto h-72 w-full" cursor>
          <VisXYContainer
            v-if="mounted"
            :data="rows"
            :x-domain="xDomain"
            :y-domain="props.series.valueAxis ?? undefined"
            :margin="{ top: 8, right: 8, bottom: 0, left: 0 }"
          >
            <VisPlotband
              v-if="targetBand"
              :from="targetBand.from"
              :to="targetBand.to"
              color="color-mix(in oklch, var(--status-on-target) 15%, transparent)"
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
            <ChartCrosshair :template="tooltip" color="var(--color-value)" />
          </VisXYContainer>
        </ChartContainer>
        <p v-if="rangeCaption" class="text-sm text-muted-foreground">{{ rangeCaption }}</p>
        <p v-if="aggregated && props.series.interval" class="text-sm text-muted-foreground">
          {{
            t('charts.aggregated', {
              count: props.series.stats.count,
              unit: props.series.interval.unit,
              size: props.series.interval.size,
            })
          }}
        </p>
      </section>

      <section class="flex flex-col gap-3">
        <h2 class="font-semibold">{{ t('charts.stats.title') }}</h2>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <div class="flex flex-col">
            <dt class="text-sm text-muted-foreground">{{ t('charts.stats.last') }}</dt>
            <dd class="tabular-nums">
              {{ value(props.series.stats.last.value) }}
              <MeasureSourceIcon :source="props.series.stats.lastSource" focusable />
              <span class="block text-sm text-muted-foreground">{{
                formatDateTime(props.series.stats.last.measuredAt)
              }}</span>
            </dd>
          </div>
          <div class="flex flex-col">
            <dt class="text-sm text-muted-foreground">{{ t('charts.stats.min') }}</dt>
            <dd class="tabular-nums">{{ value(props.series.stats.min) }}</dd>
          </div>
          <div class="flex flex-col">
            <dt class="text-sm text-muted-foreground">{{ t('charts.stats.max') }}</dt>
            <dd class="tabular-nums">{{ value(props.series.stats.max) }}</dd>
          </div>
          <div class="flex flex-col">
            <dt class="text-sm text-muted-foreground">{{ t('charts.stats.average') }}</dt>
            <dd class="tabular-nums">{{ value(props.series.stats.average) }}</dd>
          </div>
          <div class="flex flex-col">
            <dt class="text-sm text-muted-foreground">{{ t('charts.stats.count') }}</dt>
            <dd class="tabular-nums">{{ props.series.stats.count }}</dd>
          </div>
          <div v-if="props.series.stats.largestVariation" class="flex flex-col">
            <dt class="text-sm text-muted-foreground">
              {{ t('charts.stats.largest_variation') }}
            </dt>
            <dd>
              <VariationLabel
                :value="props.series.stats.largestVariation.delta"
                :decimals="props.measureType.decimals"
              />
              <span class="block text-sm text-muted-foreground">{{
                t('charts.stats.variation_dates', {
                  from: formatDateTime(props.series.stats.largestVariation.from.measuredAt),
                  to: formatDateTime(props.series.stats.largestVariation.to.measuredAt),
                })
              }}</span>
            </dd>
          </div>
        </dl>
      </section>
    </template>
  </div>
</template>
