<script setup lang="ts">
import { computed } from 'vue'
import { type StepPoint, stepCurve } from '~/composables/use_step_curve'

/**
 * The small staircase of the number of an inhabitant, on its line of the
 * population (docs/features/19-interface-redesign.md, "Population"): from
 * its first entry to "end", its last number marked, dashed when it is not
 * counted. Out of the reach of screen readers: the line says its number
 * and its last change. Sized by its container.
 */
const props = defineProps<{ points: StepPoint[]; end: number; counted: boolean }>()

const curve = computed(() =>
  stepCurve(props.points, props.end, Math.max(...props.points.map(({ count }) => count)))
)
</script>

<template>
  <span class="relative block text-chart-1" aria-hidden="true" data-step-sparkline>
    <span class="absolute inset-x-1 inset-y-[3px]">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="size-full overflow-visible">
        <path :d="curve.area" class="fill-band" />
        <path
          :d="curve.line"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
          :stroke-dasharray="props.counted ? undefined : '4 3'"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <span
        class="absolute left-full size-1.5 -translate-1/2 rounded-full bg-current"
        :style="{ top: `${curve.steps.at(-1)!.top.toFixed(2)}%` }"
      />
    </span>
  </span>
</template>
