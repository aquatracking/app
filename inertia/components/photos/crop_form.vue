<script setup lang="ts">
import { RotateCcw } from '@lucide/vue'
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { DialogFooter } from '~/components/ui/dialog'
import { squarePreview } from '~/photos/photo_preview'
import { WHOLE_PHOTO, cropToSend, moveCrop, resizeCrop, type Crop, type Grip } from '~/photos/crop'

/**
 * Content of the window "Crop photo" (docs/features/22-gallery.md,
 * "Recouper"): the photo does not move, a free rectangle over it is what
 * will be kept. The only place where a photo is loaded in full size,
 * before it is sent: it is released with the window.
 */
const props = defineProps<{ file: File; crop: Crop | null }>()
const emit = defineEmits<{ save: [crop: Crop | null, thumbnail: string]; close: [] }>()

const { t } = useI18n()

const url = ref<string | null>(null)
onMounted(() => (url.value = URL.createObjectURL(props.file)))
onBeforeUnmount(() => {
  if (url.value) URL.revokeObjectURL(url.value)
})

const image = useTemplateRef<HTMLImageElement>('image')
const photoBox = useTemplateRef<HTMLElement>('photoBox')
const ratio = ref<number | null>(null)
const failed = ref(false)
const crop = ref<Crop>(props.crop ?? WHOLE_PHOTO)

/**
 * The size of the image is that of the photo once oriented.
 */
function onLoad() {
  ratio.value = image.value!.naturalWidth / image.value!.naturalHeight
}

const EDGES: { grip: Grip; class: string }[] = [
  { grip: { x: null, y: 'start' }, class: 'inset-x-0 -top-3 h-6 cursor-ns-resize' },
  { grip: { x: null, y: 'end' }, class: 'inset-x-0 -bottom-3 h-6 cursor-ns-resize' },
  { grip: { x: 'start', y: null }, class: 'inset-y-0 -left-3 w-6 cursor-ew-resize' },
  { grip: { x: 'end', y: null }, class: 'inset-y-0 -right-3 w-6 cursor-ew-resize' },
]

const CORNERS: { name: string; grip: Grip; class: string }[] = [
  {
    name: 'top_left',
    grip: { x: 'start', y: 'start' },
    class: '-top-5.5 -left-5.5 cursor-nwse-resize',
  },
  {
    name: 'top_right',
    grip: { x: 'end', y: 'start' },
    class: '-top-5.5 -right-5.5 cursor-nesw-resize',
  },
  {
    name: 'bottom_left',
    grip: { x: 'start', y: 'end' },
    class: '-bottom-5.5 -left-5.5 cursor-nesw-resize',
  },
  {
    name: 'bottom_right',
    grip: { x: 'end', y: 'end' },
    class: '-right-5.5 -bottom-5.5 cursor-nwse-resize',
  },
]

/**
 * What a pointer holds, and the rectangle it started from: a gesture that
 * goes out of the photo comes back to the same place.
 */
let drag: { pointer: number; grip: Grip | null; x: number; y: number; from: Crop } | null = null

function onPointerdown(event: PointerEvent, grip: Grip | null) {
  if (event.button !== 0 || drag) return
  const element = event.currentTarget as HTMLElement
  element.setPointerCapture(event.pointerId)
  drag = { pointer: event.pointerId, grip, x: event.clientX, y: event.clientY, from: crop.value }
}

function onPointermove(event: PointerEvent) {
  if (drag?.pointer !== event.pointerId) return
  const box = photoBox.value!.getBoundingClientRect()
  const right = (event.clientX - drag.x) / box.width
  const down = (event.clientY - drag.y) / box.height
  crop.value = drag.grip
    ? resizeCrop(drag.from, drag.grip, right, down)
    : moveCrop(drag.from, right, down)
}

function onRelease(event: PointerEvent) {
  if (drag?.pointer === event.pointerId) drag = null
}

/** Part of the photo by which an arrow moves a corner. */
const STEP = 0.02
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
}

function onKeydown(event: KeyboardEvent, grip: Grip) {
  const arrow = ARROWS[event.key]
  if (!arrow || event.ctrlKey || event.metaKey || event.altKey) return
  event.preventDefault()
  crop.value = resizeCrop(crop.value, grip, ...arrow)
}

function save() {
  if (!image.value || ratio.value === null) return
  const { naturalWidth: width, naturalHeight: height } = image.value
  const kept = cropToSend(crop.value)
  emit('save', kept, squarePreview(image.value, { width, height }, kept))
}
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="save">
    <p>{{ t('photos.crop.description') }}</p>
    <p
      v-if="failed"
      class="rounded-lg bg-muted px-4 py-12 text-center text-muted-foreground"
      role="status"
    >
      {{ t('photos.unreadable') }}
    </p>
    <!-- A gesture on the photo neither scrolls the window nor moves the drawer -->
    <div
      v-else
      class="relative h-[min(50dvh,26rem)] touch-none overflow-hidden rounded-lg bg-muted select-none [container-type:size]"
      data-reka-swipe-ignore
    >
      <div
        ref="photoBox"
        class="absolute top-1/2 left-1/2 aspect-(--photo-ratio) w-[min(100cqw_-_3rem,(100cqh_-_3rem)_*_var(--photo-ratio))] -translate-1/2"
        :class="{ invisible: ratio === null }"
        :style="{ '--photo-ratio': ratio ?? 1 }"
      >
        <img
          v-if="url"
          ref="image"
          :src="url"
          alt=""
          draggable="false"
          class="pointer-events-none size-full"
          @load="onLoad"
          @error="failed = true"
        />
        <div
          class="absolute cursor-move shadow-[0_0_0_100vmax_var(--overlay)] ring-2 ring-tank-light"
          :style="{
            left: `${crop.x * 100}%`,
            top: `${crop.y * 100}%`,
            width: `${crop.width * 100}%`,
            height: `${crop.height * 100}%`,
          }"
          data-crop
          @pointerdown.self="onPointerdown($event, null)"
          @pointermove="onPointermove"
          @lostpointercapture="onRelease"
        >
          <div
            v-for="(edge, index) in EDGES"
            :key="index"
            class="absolute"
            :class="edge.class"
            @pointerdown="onPointerdown($event, edge.grip)"
          />
          <button
            v-for="corner in CORNERS"
            :key="corner.name"
            type="button"
            class="group absolute flex size-11 items-center justify-center outline-none"
            :class="corner.class"
            :aria-label="t(`photos.crop.${corner.name}`)"
            @pointerdown="onPointerdown($event, corner.grip)"
            @keydown="onKeydown($event, corner.grip)"
          >
            <span
              class="size-4 rounded-full border-2 border-background bg-foreground group-focus-visible:ring-3 group-focus-visible:ring-ring"
            />
          </button>
        </div>
      </div>
    </div>
    <Button
      v-if="!failed"
      type="button"
      variant="ghost"
      class="self-end"
      @click="crop = WHOLE_PHOTO"
    >
      <RotateCcw />{{ t('photos.crop.reset') }}
    </Button>
    <DialogFooter>
      <Button type="button" variant="secondary" @click="emit('close')">
        {{ t('photos.form.cancel') }}
      </Button>
      <Button v-if="!failed" type="submit" :disabled="ratio === null">
        {{ t('photos.crop.submit') }}
      </Button>
    </DialogFooter>
  </form>
</template>
