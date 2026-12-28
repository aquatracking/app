<script setup lang="ts">
import { computed } from 'vue'
import type { Data } from '@generated/data'
import reef from '~/assets/scenes/reef.svg'
import aquarium from '~/assets/scenes/aquarium.svg'
import terrarium from '~/assets/scenes/terrarium.svg'
import paludarium from '~/assets/scenes/paludarium.svg'
import { usePhoto } from '~/composables/use_photo'
import FramedPhoto from '~/components/vivariums/framed_photo.vue'

/**
 * A tank seen from the front (docs/ui.md): its photo, or the drawing of
 * its kind, behind its glass and under its lamp. It stands on the tray of
 * what follows it. Always beside the name of the vivarium, it is hidden
 * from screen readers.
 *
 * It has the shape of the vivarium and is as wide as its cabinet, unless
 * it would be too high: narrower, it is then centered on it
 * (docs/features/21-tank-shape-and-framing.md, "Taille de la cuve"). CSS
 * alone gives its size, from the width of the cabinet (cqw).
 *
 * "large" on the dashboard; "small" on a card of the home page, which
 * loses its lamp below the width of the cards, on a compact line. The
 * cards keep the same height for every tank, that of the highest one, so
 * that the cabinets of a row are aligned. "unlit" is without lamp, for
 * the empty home page.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'kind' | 'waterType' | 'imageUrl' | 'tankShape' | 'framing'>
  size: 'large' | 'small'
  unlit?: boolean
}>()

const photo = usePhoto(() => props.vivarium.imageUrl)

const scene = computed(
  () =>
    ({
      aquarium: props.vivarium.waterType === 'salt' ? reef : aquarium,
      terrarium,
      paludarium,
    })[props.vivarium.kind]
)
</script>

<template>
  <div class="@container" aria-hidden="true" data-tank>
    <div
      class="flex flex-col items-center justify-end"
      :class="{ 'lg:h-[calc(50cqw+0.75rem)]': props.size === 'small' }"
    >
      <div
        class="relative shrink-0"
        :class="[
          props.size === 'large'
            ? 'w-[min(100%,clamp(240px,50cqw,400px)*var(--tank-shape))]'
            : 'w-[min(100%,84px*var(--tank-shape))] lg:w-[min(100%,50cqw*var(--tank-shape))]',
          !props.unlit && (props.size === 'large' ? 'pt-3.5 lg:pt-5' : 'lg:pt-3'),
        ]"
        :style="{ '--tank-shape': props.vivarium.tankShape }"
      >
        <div
          v-if="!props.unlit"
          class="absolute inset-x-0 top-0 text-tank-lamp"
          :class="props.size === 'large' ? 'h-3.5 lg:h-5' : 'h-3 max-lg:hidden'"
        >
          <svg viewBox="0 0 100 10" preserveAspectRatio="none" class="size-full">
            <path
              d="M21 2L16 10M79 2L84 10"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              vector-effect="non-scaling-stroke"
            />
          </svg>
          <div
            class="absolute inset-x-[17%] top-0 rounded-[1.5px] bg-current"
            :class="props.size === 'large' ? 'h-1.25 lg:h-2' : 'h-1.25'"
          >
            <div class="absolute inset-x-1 -bottom-px h-0.5 bg-tank-light" />
          </div>
        </div>
        <div class="relative aspect-(--tank-shape) overflow-hidden rounded-[3px] bg-muted">
          <FramedPhoto
            :src="photo ?? scene"
            :shape="props.vivarium.tankShape"
            :framing="photo ? props.vivarium.framing : null"
          />
          <div class="absolute inset-0 rounded-[3px] border-2 border-tank-glass">
            <div class="absolute inset-x-0.5 inset-y-0.5 border-x border-tank-light opacity-50" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
