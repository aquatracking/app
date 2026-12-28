<script setup lang="ts">
import { computed } from 'vue'
import type { Data } from '@generated/data'
import { photoBox, shownFrame } from '#helpers/framing'

/**
 * A photo that fills its container, which has the shape of the tank, cuts
 * it and is positioned: with its framing or, without any, its largest
 * part, at the bottom (docs/features/21-tank-shape-and-framing.md).
 */
const props = defineProps<{
  src: string
  shape: number
  framing: Data.Vivarium['framing']
}>()

const placement = computed(() => {
  const { framing, shape } = props
  if (!framing) return undefined
  const frame = shownFrame(framing, shape, framing.photoRatio)
  const box = photoBox(frame, { left: 0, top: 0, width: 100, height: 100 })
  return {
    left: `${box.left}%`,
    top: `${box.top}%`,
    width: `${box.width}%`,
    height: `${box.height}%`,
  }
})
</script>

<template>
  <img
    :src="props.src"
    alt=""
    class="absolute max-w-none"
    :class="{ 'inset-0 size-full object-cover object-bottom': !placement }"
    :style="placement"
  />
</template>
