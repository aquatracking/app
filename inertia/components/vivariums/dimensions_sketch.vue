<script setup lang="ts">
import { computed } from 'vue'
import { usePreferredReducedMotion, useTransition } from '@vueuse/core'
import { useI18n } from '~/composables/use_i18n'
import {
  boxProportions,
  dimensionOf,
  dimensionsSketch,
  SKETCH,
  type Dimension,
  type TankShapes,
} from '~/composables/use_dimensions_sketch'

/**
 * The tank in perspective above the fields of its dimensions, to tell
 * which one is which (docs/features/21-tank-shape-and-framing.md): to
 * scale, its front face named, the edge of the active field highlighted.
 * Hidden from the screen readers: the help of the fields says the same.
 */
const props = defineProps<{
  length: string | number
  width: string | number
  height: string | number
  shapes: TankShapes
  active: Dimension | null
}>()

const { t } = useI18n()

const values = computed(() => ({
  length: dimensionOf(props.length),
  width: dimensionOf(props.width),
  height: dimensionOf(props.height),
}))

const motion = usePreferredReducedMotion()
const proportions = useTransition(() => boxProportions(values.value, props.shapes), {
  duration: 250,
  easing: (progress: number) => 1 - (1 - progress) ** 3,
  disabled: computed(() => motion.value === 'reduce'),
})
const sketch = computed(() => dimensionsSketch(proportions.value))

/**
 * Lines of the name of the front face, one word each on a narrow face.
 */
const frontLines = computed(() => {
  const name = t('vivariums.form.front')
  return sketch.value.texts.front.oneLine ? [name] : name.split(' ')
})

const lengthTextX = computed(() => {
  const { x, right } = sketch.value.texts.length
  return Math.min(x, right - (values.value.length ? 47 : 28))
})

/** The two texts beside the box, on two lines: the name, then the value. */
const sideTexts = computed(() => [
  { dimension: 'width' as const, anchor: 'start' as const, ...sketch.value.texts.width },
  { dimension: 'height' as const, anchor: 'end' as const, ...sketch.value.texts.height },
])
</script>

<template>
  <svg
    :viewBox="`0 0 ${SKETCH.width} ${SKETCH.height}`"
    class="pointer-events-none h-33 w-full rounded-lg bg-muted text-[13px] select-none"
    aria-hidden="true"
    data-dimensions-sketch
  >
    <g class="stroke-tank-glass" stroke-width="1.25" stroke-linejoin="round">
      <polygon
        :points="sketch.top"
        class="fill-[color-mix(in_oklab,var(--tank-glass)_7%,var(--card))]"
      />
      <polygon
        :points="sketch.side"
        class="fill-[color-mix(in_oklab,var(--tank-glass)_16%,var(--muted))]"
      />
    </g>
    <rect
      v-bind="sketch.front"
      class="fill-[color-mix(in_oklab,var(--primary)_16%,var(--card))] stroke-foreground"
      stroke-width="1.75"
      stroke-linejoin="round"
      data-front
    />
    <line
      v-if="props.active"
      v-bind="sketch.edges[props.active]"
      class="stroke-primary"
      stroke-width="4.5"
      stroke-linecap="round"
      :data-active="props.active"
    />
    <text class="fill-foreground font-semibold" text-anchor="middle">
      <tspan
        v-for="(line, index) in frontLines"
        :key="line"
        :x="sketch.texts.front.x"
        :y="sketch.texts.front.y + 4.5 + (index - (frontLines.length - 1) / 2) * 15"
      >
        {{ line }}
      </tspan>
    </text>
    <text
      :x="lengthTextX"
      :y="sketch.texts.length.y"
      text-anchor="middle"
      :class="props.active === 'length' ? 'fill-primary font-semibold' : 'fill-muted-foreground'"
    >
      {{ t('vivariums.form.length') }}
      <tspan
        v-if="values.length"
        class="font-semibold"
        :class="{ 'fill-foreground': props.active !== 'length' }"
      >
        {{ values.length }} cm
      </tspan>
    </text>
    <text
      v-for="{ dimension, anchor, x, y } in sideTexts"
      :key="dimension"
      :text-anchor="anchor"
      :class="props.active === dimension ? 'fill-primary font-semibold' : 'fill-muted-foreground'"
    >
      <tspan :x="x" :y="values[dimension] ? y : y + 8">
        {{ t(`vivariums.form.${dimension}`) }}
      </tspan>
      <tspan
        v-if="values[dimension]"
        :x="x"
        :y="y + 16"
        class="font-semibold"
        :class="{ 'fill-foreground': props.active !== dimension }"
      >
        {{ values[dimension] }} cm
      </tspan>
    </text>
  </svg>
</template>
