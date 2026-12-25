<script setup lang="ts">
import { computed } from 'vue'
import type { Data } from '@generated/data'

/**
 * The curve of the last 30 days on a tile (docs/features/07-charts.md),
 * on a real time axis, the bounds of the 30d range, and on the value axis
 * computed by the server (minimum span of the type). Behind it, the grey
 * band of the target range, which does not change the scale: it is cut at
 * the edge, that it reaches where the range has no bound
 * (docs/features/19-interface-redesign.md, "Tableau de bord"). The last
 * point is marked. Nothing under two points. Sized by its container.
 */
const props = defineProps<{
  sparkline: Data.Tile['sparkline']
  targetRange: Data.Tile['targetRange']
}>()

/** Position from the top of the value axis, in percent. */
function topOf(value: number, [min, max]: number[]) {
  return 100 - ((value - min) / (max - min)) * 100
}

const points = computed(() => {
  const { start, end, points: measures, valueAxis } = props.sparkline
  if (measures.length < 2 || !valueAxis) return null
  const [from, to] = [Date.parse(start), Date.parse(end)]
  return measures.map(({ measuredAt, value }) => ({
    left: ((Date.parse(measuredAt) - from) / (to - from || 1)) * 100,
    top: topOf(value, valueAxis),
  }))
})
const line = computed(() =>
  points.value?.map(({ left, top }) => `${left.toFixed(1)},${top.toFixed(1)}`).join(' ')
)
const last = computed(() => points.value?.at(-1))

/**
 * Edges of the band, from the top, in percent: null without a target
 * range, or when it is entirely out of the axis.
 */
const band = computed(() => {
  const { valueAxis } = props.sparkline
  const { targetMin, targetMax } = props.targetRange
  if (!valueAxis || (targetMin === null && targetMax === null)) return null
  const top = targetMax === null ? 0 : Math.max(0, topOf(targetMax, valueAxis))
  const bottom = targetMin === null ? 100 : Math.min(100, topOf(targetMin, valueAxis))
  return top < bottom ? { top, bottom } : null
})

/** The curve keeps 5 px above and below, the band goes to the edge. */
function inset(percent: number) {
  return percent <= 0 ? '0px' : `calc(5px + (100% - 10px) * ${(percent / 100).toFixed(3)})`
}
</script>

<template>
  <span v-if="line && last" class="relative block" aria-hidden="true">
    <span
      v-if="band"
      class="absolute inset-x-0 rounded-[2px] bg-band"
      :style="{ top: inset(band.top), bottom: inset(100 - band.bottom) }"
      :data-band="`${band.top.toFixed(1)} ${band.bottom.toFixed(1)}`"
    />
    <span class="absolute inset-x-1 inset-y-[5px]">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="size-full overflow-visible">
        <polyline
          :points="line"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <span
        class="absolute size-1.5 -translate-1/2 rounded-full bg-current"
        :style="{ left: `${last.left.toFixed(1)}%`, top: `${last.top.toFixed(1)}%` }"
      />
    </span>
  </span>
</template>
