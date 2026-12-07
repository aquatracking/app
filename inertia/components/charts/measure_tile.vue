<script setup lang="ts">
import { computed } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Card } from '~/components/ui/card'
import { Badge } from '~/components/ui/badge'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useMeasures } from '~/composables/use_measures'
import VariationLabel from '~/components/charts/variation_label.vue'
import MeasureSourceIcon from '~/components/charts/measure_source_icon.vue'
import DueMark from '~/components/charts/due_mark.vue'
import { STATUS_COLORS, STATUS_ICONS, useTargetRanges } from '~/composables/use_target_ranges'

/**
 * A tile of the dashboard (docs/features/07-charts.md): the last value of
 * a tracked measure, its age, its variation and the curve of the last 30
 * days; a last value of a sensor has its icon beside its age, and its
 * variation is over 24 h (docs/features/12-sensors.md). With a target
 * range, a badge with an icon and a label gives the status of the last
 * value (docs/features/10-target-ranges.md); with a level, a mark follows
 * it on the same line, and a stale value is dimmed, as is its curve
 * (docs/features/14-measure-schedule.md). The colour is never the only
 * information. Opens the chart of the type.
 *
 * Two layouts on the same markup, by the width of the grid (container
 * query, inertia/pages/vivariums/show.vue). From two columns, a column:
 * the line of the badges keeps its height when empty, so that the values
 * of a row line up. In one column, compact: the name and the badges on
 * the left, the value and its age on the right, neither curve nor
 * reserved line.
 */
const props = defineProps<{ vivariumId: string; tile: Data.Tile }>()

const { t } = useI18n()
const { formatRelative, formatDateTime } = useDates()
const { typeLabel, formatValue } = useMeasures()
const { statusLabel } = useTargetRanges()

const WIDTH = 100
const HEIGHT = 32

/**
 * The sparkline on a real time axis, the bounds of the 30d range, and on
 * the value axis computed by the server (minimum span of the type), as
 * SVG coordinates.
 */
const sparkline = computed(() => {
  const { start, end, points, valueAxis } = props.tile.sparkline
  if (points.length < 2 || !valueAxis) {
    return null
  }
  const [minX, maxX] = [new Date(start).getTime(), new Date(end).getTime()]
  const [minY, maxY] = valueAxis
  return points
    .map(({ measuredAt, value }) => {
      const left = ((new Date(measuredAt).getTime() - minX) / (maxX - minX || 1)) * WIDTH
      const top = HEIGHT - ((value - minY) / (maxY - minY)) * HEIGHT
      return `${left.toFixed(1)},${top.toFixed(1)}`
    })
    .join(' ')
})
</script>

<template>
  <Card
    class="gap-0 py-0 transition-shadow hover:shadow-md"
    :data-status="props.tile.status ?? undefined"
    :data-due-status="props.tile.dueStatus ?? undefined"
  >
    <Link
      route="charts.show"
      :params="{ id: props.vivariumId, code: props.tile.measureType.code }"
      class="flex h-full items-center justify-between gap-3 px-4 py-3 @[30rem]:flex-col @[30rem]:items-stretch @[30rem]:justify-start @[30rem]:gap-2 @[30rem]:py-4"
    >
      <div class="flex min-w-0 flex-col gap-1.5 @[30rem]:contents">
        <h2 class="text-sm text-muted-foreground">{{ typeLabel(props.tile.measureType) }}</h2>
        <div
          class="flex-wrap items-center gap-1 @[30rem]:flex @[30rem]:min-h-5"
          :class="props.tile.status || props.tile.dueStatus ? 'flex' : 'hidden'"
        >
          <Badge v-if="props.tile.status" :class="STATUS_COLORS[props.tile.status].badge">
            <component :is="STATUS_ICONS[props.tile.status]" aria-hidden="true" />
            {{ statusLabel(props.tile.status) }}
          </Badge>
          <DueMark v-if="props.tile.dueStatus" :status="props.tile.dueStatus" />
        </div>
      </div>
      <template v-if="props.tile.last">
        <div class="flex shrink-0 flex-col items-end gap-0.5 text-right @[30rem]:contents">
          <p
            class="text-xl tabular-nums @[30rem]:text-left @[30rem]:text-2xl"
            :class="
              props.tile.dueStatus === 'stale'
                ? 'font-normal text-muted-foreground'
                : 'font-semibold'
            "
          >
            {{ formatValue(props.tile.last.value, props.tile.measureType.decimals) }}
            <span
              v-if="props.tile.measureType.unit"
              class="text-sm font-normal text-muted-foreground"
            >
              {{ props.tile.measureType.unit }}</span
            >
          </p>
          <p
            class="flex flex-wrap justify-end gap-x-2 text-sm text-muted-foreground @[30rem]:justify-between @[30rem]:text-left"
          >
            <span class="inline-flex items-center gap-1">
              <time
                :datetime="props.tile.last.measuredAt"
                :title="formatDateTime(props.tile.last.measuredAt)"
                >{{ formatRelative(props.tile.last.measuredAt) }}</time
              >
              <MeasureSourceIcon :source="props.tile.lastSource" />
            </span>
            <span v-if="props.tile.variation !== null">
              <VariationLabel
                :value="props.tile.variation"
                :decimals="props.tile.measureType.decimals"
              />
              <template v-if="props.tile.variationPeriod === 'day'">
                {{ t('charts.tiles.over_day') }}</template
              >
            </span>
          </p>
        </div>
        <svg
          v-if="sparkline"
          :viewBox="`-2 -2 ${WIDTH + 4} ${HEIGHT + 4}`"
          preserveAspectRatio="none"
          class="mt-auto hidden h-8 w-full @[30rem]:block"
          :class="props.tile.dueStatus === 'stale' ? 'text-muted-foreground' : 'text-primary'"
          aria-hidden="true"
        >
          <polyline
            :points="sparkline"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke"
          />
        </svg>
      </template>
      <p v-else class="shrink-0 text-muted-foreground">{{ t('charts.tiles.no_measure') }}</p>
    </Link>
  </Card>
</template>
