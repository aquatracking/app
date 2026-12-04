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
import { STATUS_COLORS, STATUS_ICONS, useTargetRanges } from '~/composables/use_target_ranges'

/**
 * A tile of the dashboard (docs/features/07-charts.md): the last value of
 * a tracked measure, its age, its variation and the curve of the last 30
 * days; a last value of a sensor names it in the title of its age, and
 * its variation is over 24 h (docs/features/12-sensors.md). With a target range, a badge with an icon and a label give the
 * status of the last value (docs/features/10-target-ranges.md); the
 * colour is never the only information. The line of the badge keeps its
 * height without a status, so that the values of a row line up. Opens
 * the chart of the type.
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
/**
 * Full date of the last value, with its sensor if it sent it.
 */
const lastTitle = computed(() => {
  const { last, lastSource } = props.tile
  if (!last) return undefined
  const date = formatDateTime(last.measuredAt)
  return lastSource?.source === 'device'
    ? `${date} · ${t('charts.tiles.from_device', { name: lastSource.deviceName })}`
    : date
})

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
  >
    <Link
      route="charts.show"
      :params="{ id: props.vivariumId, code: props.tile.measureType.code }"
      class="flex h-full flex-col gap-2 p-4"
    >
      <h2 class="text-sm text-muted-foreground">{{ typeLabel(props.tile.measureType) }}</h2>
      <div class="h-5">
        <Badge v-if="props.tile.status" :class="STATUS_COLORS[props.tile.status].badge">
          <component :is="STATUS_ICONS[props.tile.status]" aria-hidden="true" />
          {{ statusLabel(props.tile.status) }}
        </Badge>
      </div>
      <template v-if="props.tile.last">
        <p class="text-2xl font-semibold tabular-nums">
          {{ formatValue(props.tile.last.value, props.tile.measureType.decimals) }}
          <span
            v-if="props.tile.measureType.unit"
            class="text-sm font-normal text-muted-foreground"
          >
            {{ props.tile.measureType.unit }}</span
          >
        </p>
        <p class="flex flex-wrap justify-between gap-x-2 text-sm text-muted-foreground">
          <time :datetime="props.tile.last.measuredAt" :title="lastTitle">{{
            formatRelative(props.tile.last.measuredAt)
          }}</time>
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
        <svg
          v-if="sparkline"
          :viewBox="`-2 -2 ${WIDTH + 4} ${HEIGHT + 4}`"
          preserveAspectRatio="none"
          class="mt-auto h-8 w-full text-primary"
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
      <p v-else class="text-muted-foreground">{{ t('charts.tiles.no_measure') }}</p>
    </Link>
  </Card>
</template>
