<script setup lang="ts">
import { computed } from 'vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { usePopulation } from '~/composables/use_population'
import { countTicks, placeTexts, stepCurve, type TextAlign } from '~/composables/use_step_curve'

/**
 * The staircase "Over time" of the number of an inhabitant
 * (docs/features/19-interface-redesign.md, "Page d'un habitant"): a real
 * time axis from its first entry to "end" (now, or its departure), the
 * number from 0, and above each step what changed it. Dashed when it is
 * not counted. Screen readers get a sentence instead.
 *
 * The texts are chosen for two widths of the plot, and the container says
 * which ones show: the server and the browser draw the same thing.
 */
const props = defineProps<{
  points: Data.EvolutionPoint[]
  end: number
  /**
   * The curve ends with the departure of the inhabitant, not today.
   */
  departed: boolean
  counted: boolean
}>()

const { t } = useI18n()
const { formatShortDate } = useDates()
const { formatCount, formatDifference, longDate } = usePopulation()

/** Smallest width of the plot in each layout, in pixels: at 320 px, then from "@xl". */
const LAYOUTS = [
  { width: 210, dates: 3, class: '@xl:hidden' },
  { width: 510, dates: 6, class: 'hidden @xl:block' },
] as const
/** More entries than that, and their dots would hide the curve. */
const MAX_DOTS = 20

const counts = computed(() => props.points.map(({ count }) => count))
const ticks = computed(() => countTicks(Math.max(...counts.value)))
const max = computed(() => ticks.value.at(-1)!)
const curve = computed(() => stepCurve(props.points, props.end, max.value))

/**
 * "+10" on a first arrival, "−1", "+6", "écart −3" on a count.
 */
function changeOf({ movement, count, difference }: Data.EvolutionPoint, index: number) {
  if (index === 0) {
    const arrived = movement === 'arrival' || movement === 'birth'
    return arrived && count > 0 ? { size: count, text: formatDifference(count) } : null
  }
  if (difference === null) return null
  const text = formatDifference(difference)
  return {
    size: Math.abs(difference),
    text: movement === 'census' ? t('population.difference', { difference: text }) : text,
  }
}

/**
 * Each change stands above the highest side of its step. The largest win
 * over their neighbours, then the most recent.
 */
const changes = computed(() => {
  const { steps } = curve.value
  return props.points
    .flatMap((point, index) => {
      const change = changeOf(point, index)
      const { left, top } = steps[index]
      return change
        ? [{ ...change, left, index, top: Math.min(top, steps[index - 1]?.top ?? 100) }]
        : []
    })
    .sort((one, other) => other.size - one.size || other.index - one.index)
})

/**
 * A text under a higher part of the curve would be crossed by it.
 */
function isAboveCurve({ top }: { top: number }, from: number, to: number) {
  const { steps } = curve.value
  return !steps.some(
    (step, index) => step.top < top && step.left < to && (steps[index + 1]?.left ?? 100) > from
  )
}

/**
 * The first date and the last one, then regular ones between them.
 */
function datesOf(intervals: number) {
  const start = Date.parse(props.points[0].occurredAt)
  const dateAt = (share: number) =>
    formatShortDate(new Date(start + (props.end - start) * share).toISOString())
  const [first, last] = [dateAt(0), dateAt(1)]
  const dates = [{ left: 100, text: props.departed ? last : t('routine.marks.today') }]
  if (first !== last) dates.push({ left: 0, text: first })
  for (let index = 1; index < intervals; index++) {
    const text = dateAt(index / intervals)
    if (text !== first && text !== last && dates.every((date) => date.text !== text)) {
      dates.push({ left: (index / intervals) * 100, text })
    }
  }
  return dates
}

const layouts = computed(() =>
  LAYOUTS.map((layout) => ({
    class: layout.class,
    changes: placeTexts(changes.value, layout.width, isAboveCurve),
    dates: placeTexts(datesOf(layout.dates - 1), layout.width),
  }))
)

const ALIGNMENTS: Record<TextAlign, string> = {
  start: '',
  center: '-translate-x-1/2',
  end: '-translate-x-full',
}

const description = computed(() =>
  t('population.evolution.description', {
    entries: props.points.length,
    from: longDate(props.points[0].occurredAt),
    to: longDate(new Date(props.end).toISOString()),
    first: formatCount(counts.value[0]),
    last: formatCount(counts.value.at(-1)!),
    min: formatCount(Math.min(...counts.value)),
    max: formatCount(Math.max(...counts.value)),
  })
)
</script>

<template>
  <div class="@container" data-step-curve>
    <p class="sr-only" data-description>{{ description }}</p>
    <div
      class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs text-muted-foreground tabular-nums"
      aria-hidden="true"
    >
      <!-- As wide as the longest number -->
      <div class="relative mt-6 text-right">
        <span class="invisible">{{ formatCount(max) }}</span>
        <span
          v-for="tick in ticks"
          :key="tick"
          class="absolute right-0 -translate-y-1/2"
          :style="{ top: `${100 - (tick / max) * 100}%` }"
          >{{ formatCount(tick) }}</span
        >
      </div>
      <div class="relative mt-6 h-44">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="absolute inset-0 size-full">
          <path :d="curve.area" class="fill-band" />
        </svg>
        <span
          v-for="tick in ticks"
          :key="tick"
          class="absolute inset-x-0 border-t"
          :style="{ top: `${100 - (tick / max) * 100}%` }"
        />
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          class="absolute inset-0 size-full overflow-visible text-chart-1"
        >
          <path
            :d="curve.line"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linejoin="round"
            :stroke-dasharray="props.counted ? undefined : '5 4'"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <template v-if="curve.steps.length <= MAX_DOTS">
          <span
            v-for="(step, index) in curve.steps"
            :key="index"
            class="absolute size-2.25 -translate-1/2 rounded-full border-2 border-chart-1 bg-card"
            :style="{ left: `${step.left.toFixed(2)}%`, top: `${step.top.toFixed(2)}%` }"
          />
        </template>
        <div v-for="layout in layouts" :key="layout.class" :class="layout.class">
          <span
            v-for="change in layout.changes"
            :key="change.index"
            class="absolute -mt-1.5 -translate-y-full font-medium whitespace-nowrap text-foreground"
            :class="ALIGNMENTS[change.align]"
            :style="{ left: `${change.left.toFixed(2)}%`, top: `${change.top.toFixed(2)}%` }"
            data-change
            >{{ change.text }}</span
          >
        </div>
      </div>
      <div class="relative col-start-2 mt-2 h-4">
        <div v-for="layout in layouts" :key="layout.class" :class="layout.class">
          <span
            v-for="date in layout.dates"
            :key="date.left"
            class="absolute whitespace-nowrap"
            :class="ALIGNMENTS[date.align]"
            :style="{ left: `${date.left}%` }"
            >{{ date.text }}</span
          >
        </div>
      </div>
    </div>
  </div>
</template>
