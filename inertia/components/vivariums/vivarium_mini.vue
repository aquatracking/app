<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { Data } from '@generated/data'

/**
 * The miniature of a tank, seen from the front (docs/ui.md): its photo,
 * or the drawing of its kind when it has none or its file cannot be
 * loaded (e.g. missing from the disk). Always beside the name of the
 * vivarium, it is hidden from screen readers.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'kind' | 'waterType' | 'imageUrl'>
}>()

/**
 * The browser may fail to load the image before hydration attaches a
 * listener: it is asked for again once mounted, from its cache.
 */
const failedUrl = ref<string | null>(null)
function probe() {
  const url = props.vivarium.imageUrl
  if (!url) return
  const image = new Image()
  image.onerror = () => {
    failedUrl.value = url
  }
  image.src = url
}
onMounted(probe)
watch(() => props.vivarium.imageUrl, probe)

const photo = computed(() =>
  props.vivarium.imageUrl !== failedUrl.value ? props.vivarium.imageUrl : null
)

const FRESHWATER = [
  ['fill-kind-aquarium', 'M3 11H33V30H3Z'],
  ['fill-kind-soil', 'M3 25C10 22 16 26 33 26V31H3Z'],
  [
    'fill-kind-plant',
    'M8 25C6 20 9 17 7 12C11 16 11 20 10 25ZM12 25C12 21 15 20 14.5 15C17.5 19 16 22 14.5 25.5Z',
  ],
  ['fill-kind-rock', 'M20 26.5L22 20.5L26 19L29.5 26.5Z'],
]
const REEF = [
  ['fill-kind-aquarium', 'M3 11H33V30H3Z'],
  ['fill-kind-rock', 'M6 27L10 18L16 16L20 22L24 21L28 27Z'],
  [
    'fill-kind-plant',
    'M12 16C9 13.5 9.5 12 9 11C12 12 12.5 13 13 14.5C13.5 13 14 12 17 11.5C15.5 13 15.5 14.5 14 16.5Z',
  ],
  ['fill-kind-sand', 'M3 27H33V31H3Z'],
]
const TERRARIUM = [
  ['fill-kind-terrarium', 'M3 5H33V31H3Z'],
  ['fill-kind-plant', 'M10 25C5 20 5 15 7 12C9 15 9 17 10 19C11 15 13 12 16 11C16 16 14 21 12 25Z'],
  ['fill-kind-rock', 'M14 26L31 12L31 14.5L19 26Z'],
  ['fill-kind-soil', 'M3 25H33V31H3Z'],
]
const PALUDARIUM = [
  ['fill-kind-paludarium', 'M3 20H33V31H3Z'],
  ['fill-kind-soil', 'M3 17C10 16 14 18 16 24L17 31H3Z'],
  ['fill-kind-plant', 'M8 17C4 13 5 9 6 7C8 9 9 11 9 13C10 10 12 8 15 7.5C15 12 12 15 10 17Z'],
  ['fill-kind-rock', 'M12 15C20 9 26 14 27 27L25 27C24 17 19 14 13 17Z'],
]

const shapes = computed(
  () =>
    ({
      aquarium: props.vivarium.waterType === 'salt' ? REEF : FRESHWATER,
      terrarium: TERRARIUM,
      paludarium: PALUDARIUM,
    })[props.vivarium.kind]
)
</script>

<template>
  <svg viewBox="0 0 36 36" class="shrink-0" aria-hidden="true" data-mini>
    <path class="fill-kind-glass" d="M3 5H33V31H3Z" />
    <image
      v-if="photo"
      :href="photo"
      x="3"
      y="5"
      width="30"
      height="26"
      preserveAspectRatio="xMidYMid slice"
    />
    <template v-else>
      <path v-for="[color, shape] in shapes" :key="shape" :class="color" :d="shape" />
    </template>
    <path
      class="fill-none stroke-kind-frame"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M3 5V31H33V5"
    />
  </svg>
</template>
