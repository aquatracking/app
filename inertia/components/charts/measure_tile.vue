<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useMeasures } from '~/composables/use_measures'
import { useTargetRanges } from '~/composables/use_target_ranges'
import VariationLabel from '~/components/charts/variation_label.vue'
import MeasureSourceIcon from '~/components/charts/measure_source_icon.vue'
import Sparkline from '~/components/charts/sparkline.vue'
import MeasureState from '~/components/measure_state.vue'

/**
 * A tile of the dashboard (docs/features/07-charts.md): the last value of
 * a tracked measure, its age, its variation and the curve of the last 30
 * days; a last value of a sensor has its icon beside its age, and its
 * variation is over 24 h (docs/features/12-sensors.md). With a target
 * range, an icon and a label give the status of the last value
 * (docs/features/10-target-ranges.md); with a level, a mark follows it on
 * the same line, and a stale value is dimmed, as is its curve
 * (docs/features/14-measure-schedule.md). The colour is never the only
 * information. Opens the chart of the type.
 *
 * A place of the cabinet (docs/ui.md), on the same markup in its two
 * layouts: a line below 1024 px, its curve between its name and its
 * value; then a place with its curve below, as wide as it. Its right and
 * bottom rules close it, whatever the number of tiles: the grid that
 * holds it lets the last ones go under the edge of the cabinet. Short of
 * room, the unit goes under the value: the name is never cut in a word.
 */
const props = defineProps<{ vivariumId: string; tile: Data.Tile }>()

const { t } = useI18n()
const { formatRelative, formatDateTime } = useDates()
const { typeLabel, formatValue } = useMeasures()
const { targetLabel } = useTargetRanges()
</script>

<template>
  <div
    class="border-b lg:border-r"
    :data-status="props.tile.status ?? undefined"
    :data-due-status="props.tile.dueStatus ?? undefined"
  >
    <Link
      route="charts.show"
      :params="{ id: props.vivariumId, code: props.tile.measureType.code }"
      class="grid h-full min-h-17 grid-cols-[minmax(min-content,1fr)_auto_auto] content-center items-center gap-x-2.5 px-3.5 py-2.5 transition-colors outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset lg:grid-cols-[minmax(min-content,1fr)_auto] lg:grid-rows-[auto_1fr_auto] lg:content-stretch lg:items-start lg:pt-4 min-[90rem]:px-4.5"
    >
      <div class="col-start-1 row-start-1">
        <h2 class="font-semibold">{{ typeLabel(props.tile.measureType) }}</h2>
        <div
          v-if="props.tile.status || props.tile.dueStatus"
          class="flex flex-wrap gap-x-2 whitespace-nowrap lg:mt-0.5"
        >
          <MeasureState v-if="props.tile.status" :state="props.tile.status" text />
          <MeasureState
            v-if="props.tile.dueStatus"
            :state="props.tile.dueStatus"
            text
            class="text-foreground"
          />
        </div>
      </div>
      <div
        class="col-start-3 row-span-2 row-start-1 text-right lg:col-start-2 lg:row-span-1"
        :class="{ 'text-muted-foreground': props.tile.dueStatus === 'stale' }"
      >
        <template v-if="props.tile.last">
          <p
            class="flex flex-wrap items-baseline justify-end gap-x-1 text-2xl leading-tight font-semibold tracking-tight tabular-nums min-[90rem]:text-[1.75rem]"
          >
            {{ formatValue(props.tile.last.value, props.tile.measureType.decimals) }}
            <span
              v-if="props.tile.measureType.unit"
              class="text-[0.8125rem] font-normal tracking-normal text-muted-foreground"
            >
              {{ props.tile.measureType.unit }}</span
            >
          </p>
          <p
            v-if="props.tile.variation !== null"
            class="flex flex-wrap justify-end gap-x-1 text-[0.8125rem] whitespace-nowrap text-muted-foreground"
          >
            <VariationLabel
              :value="props.tile.variation"
              :decimals="props.tile.measureType.decimals"
            />
            {{ ' ' }}
            <span v-if="props.tile.variationPeriod === 'day'">{{
              t('charts.tiles.over_day')
            }}</span>
          </p>
        </template>
        <p v-else class="text-sm text-muted-foreground">{{ t('charts.tiles.no_measure') }}</p>
      </div>
      <p
        class="col-start-1 row-start-2 flex flex-wrap items-center gap-x-1 text-[0.8125rem] text-muted-foreground lg:col-span-2 lg:self-end lg:pt-2"
      >
        <span v-if="props.tile.last" class="inline-flex items-center gap-1">
          <time
            :datetime="props.tile.last.measuredAt"
            :title="formatDateTime(props.tile.last.measuredAt)"
            >{{ formatRelative(props.tile.last.measuredAt, 'short') }}</time
          >
          <MeasureSourceIcon :source="props.tile.lastSource" />
          <span aria-hidden="true">·</span>
        </span>
        <span data-target-range>{{
          targetLabel(props.tile.targetRange, props.tile.measureType.decimals)
        }}</span>
      </p>
      <Sparkline
        :sparkline="props.tile.sparkline"
        :target-range="props.tile.targetRange"
        class="col-start-2 row-span-2 row-start-1 h-8.5 w-13 lg:col-span-2 lg:col-start-1 lg:row-span-1 lg:row-start-3 lg:mt-2.5 lg:h-10.5 lg:w-full"
        :class="props.tile.dueStatus === 'stale' ? 'text-muted-foreground' : 'text-primary'"
      />
    </Link>
  </div>
</template>
