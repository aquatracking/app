<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useRouter } from '@adonisjs/inertia/vue'
import { Minus, Plus, RotateCcw } from '@lucide/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { returnQs, type WindowReturn } from '~/composables/use_window_return'
import { DialogFooter } from '~/components/ui/dialog'
import FramedPhoto from '~/components/vivariums/framed_photo.vue'
import VivariumMini from '~/components/vivariums/vivarium_mini.vue'
import {
  MAX_ZOOM,
  defaultFrame,
  isDefaultFrame,
  largestHeight,
  shownFrame,
  type Frame,
  type Framing,
} from '#helpers/framing'

/**
 * Content of the window "Adjust framing"
 * (docs/features/21-tank-shape-and-framing.md): the photo moves and grows
 * under a fixed frame with the shape of the tank, from what the tank
 * shows. Mounted each time the window opens, it starts from the saved
 * framing. The default one is saved as none, for the photo to stay at the
 * bottom when the shape changes.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id' | 'kind' | 'waterType' | 'tankShape' | 'framing'> & {
    coverId: string
    imageUrl: string
  }
  returnTo: WindowReturn
  /**
   * The only props to reload after saving, on a page that keeps the others.
   */
  only?: string[]
}>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const router = useRouter()

const { framing: saved, tankShape: shape } = props.vivarium
const photoRatio = ref(saved?.photoRatio ?? null)
const frame = ref<Frame | null>(saved && shownFrame(saved, shape, saved.photoRatio))

/**
 * Without a saved framing, the ratio of the photo is only known once it
 * is loaded.
 */
function onLoad(event: Event) {
  if (photoRatio.value !== null) return
  const { naturalWidth, naturalHeight } = event.target as HTMLImageElement
  photoRatio.value = naturalWidth / naturalHeight
  reset()
}

function reset() {
  if (photoRatio.value !== null) frame.value = defaultFrame(shape, photoRatio.value)
}

const framing = computed(() => {
  if (!frame.value || photoRatio.value === null) return null
  const { x, y, height } = frame.value
  return { x, y, height, photoRatio: photoRatio.value }
})

function show(next: Framing) {
  if (photoRatio.value !== null) frame.value = shownFrame(next, shape, photoRatio.value)
}

const zoom = computed(() =>
  frame.value && photoRatio.value !== null
    ? largestHeight(shape, photoRatio.value) / frame.value.height
    : 1
)

interface Point {
  x: number
  y: number
}

/**
 * Moves the photo under the frame, by a part of the size of the frame.
 */
function move(right: number, down: number) {
  if (!frame.value) return
  const { x, y, width, height } = frame.value
  show({ x: x - right * width, y: y - down * height, height })
}

/**
 * Zooms while a point stays in place, given from the center of the frame
 * in parts of its size: the center by default.
 */
function zoomBy(factor: number, point: Point = { x: 0, y: 0 }) {
  const before = frame.value
  if (!before || photoRatio.value === null) return
  const after = shownFrame({ ...before, height: before.height / factor }, shape, photoRatio.value)
  show({
    x: before.x + point.x * (before.width - after.width),
    y: before.y + point.y * (before.height - after.height),
    height: after.height,
  })
}

const ZOOM_STEP = 1.2

function onSlide(event: Event) {
  zoomBy(Number((event.target as HTMLInputElement).value) / zoom.value)
}

/** Part of the frame by which an arrow moves the photo. */
const MOVE_STEP = 0.05

const KEYS: Record<string, () => void> = {
  'ArrowLeft': () => move(-MOVE_STEP, 0),
  'ArrowRight': () => move(MOVE_STEP, 0),
  'ArrowUp': () => move(0, -MOVE_STEP),
  'ArrowDown': () => move(0, MOVE_STEP),
  '+': () => zoomBy(ZOOM_STEP),
  '-': () => zoomBy(1 / ZOOM_STEP),
}

/**
 * With a modifier, a key is a shortcut of the browser.
 */
function onKeydown(event: KeyboardEvent) {
  const action = KEYS[event.key]
  if (!action || event.ctrlKey || event.metaKey || event.altKey) return
  event.preventDefault()
  action()
}

const frameElement = useTemplateRef<HTMLElement>('frameElement')

/**
 * A point of the screen, from the center of the frame, in parts of its size.
 */
function inFrame({ x, y }: Point): Point {
  const box = frameElement.value!.getBoundingClientRect()
  return { x: (x - box.left) / box.width - 0.5, y: (y - box.top) / box.height - 0.5 }
}

/** Pixels of a line and of a page, the other units of a wheel. */
const WHEEL_UNITS = [1, 16, 400]

/**
 * A pinch on a trackpad is a wheel with the Ctrl key, in smaller steps.
 */
function onWheel(event: WheelEvent) {
  const pixels = event.deltaY * WHEEL_UNITS[event.deltaMode]
  const point = inFrame({ x: event.clientX, y: event.clientY })
  zoomBy(Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.002)), point)
}

/** The mouse, or up to two fingers, on the photo. */
const pointers = new Map<number, Point>()

function grip() {
  const [first, second = first] = [...pointers.values()]
  return {
    center: inFrame({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }),
    spread: Math.max(Math.hypot(first.x - second.x, first.y - second.y), 1),
  }
}

function onPointerdown(event: PointerEvent) {
  if (event.button !== 0 || pointers.size === 2) return
  const stage = event.currentTarget as HTMLElement
  stage.setPointerCapture(event.pointerId)
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
}

function onPointermove(event: PointerEvent) {
  if (!pointers.has(event.pointerId)) return
  const before = grip()
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  const after = grip()
  move(after.center.x - before.center.x, after.center.y - before.center.y)
  zoomBy(after.spread / before.spread, after.center)
}

const processing = ref(false)

function save() {
  if (!frame.value || photoRatio.value === null) return
  const { x, y, height } = frame.value
  const { id, coverId } = props.vivarium
  router.put(
    {
      route: 'photo_framings.update',
      routeParams: { id, photoId: coverId },
      qs: returnQs(props.returnTo),
    },
    isDefaultFrame(frame.value, shape, photoRatio.value)
      ? { x: null, y: null, height: null }
      : { x, y, height },
    {
      preserveScroll: true,
      only: props.only ?? [],
      onStart: () => (processing.value = true),
      onSuccess: () => emit('close'),
      onFinish: () => (processing.value = false),
    }
  )
}
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="save">
    <!-- A gesture on the photo neither scrolls the page nor moves the drawer -->
    <div
      class="relative h-[min(45dvh,22rem)] cursor-grab touch-none overflow-hidden rounded-lg bg-muted outline-none select-none [container-type:size] focus-visible:ring-3 focus-visible:ring-ring active:cursor-grabbing"
      role="application"
      tabindex="0"
      :aria-label="t('vivariums.framing.photo')"
      data-reka-swipe-ignore
      @keydown="onKeydown"
      @wheel.prevent="onWheel"
      @pointerdown="onPointerdown"
      @pointermove="onPointermove"
      @lostpointercapture="pointers.delete($event.pointerId)"
    >
      <div
        ref="frameElement"
        class="absolute top-1/2 left-1/2 aspect-(--tank-shape) w-[min(100cqw_-_3rem,(100cqh_-_3rem)_*_var(--tank-shape))] -translate-1/2"
        :style="{ '--tank-shape': shape }"
      >
        <FramedPhoto
          :src="props.vivarium.imageUrl"
          :shape="shape"
          :framing="framing"
          class="pointer-events-none"
          @load="onLoad"
        />
        <div
          class="absolute inset-0 rounded-[3px] shadow-[0_0_0_100vmax_var(--overlay)] ring-2 ring-tank-light"
        />
      </div>
    </div>

    <div class="flex items-center gap-2">
      <Button
        type="button"
        variant="secondary"
        size="icon"
        :aria-label="t('vivariums.framing.zoom_out')"
        @click="zoomBy(1 / ZOOM_STEP)"
      >
        <Minus />
      </Button>
      <input
        type="range"
        class="h-11 min-w-0 flex-1 accent-primary"
        min="1"
        :max="MAX_ZOOM"
        step="0.1"
        :value="zoom"
        :aria-label="t('vivariums.framing.zoom')"
        data-reka-swipe-ignore
        @input="onSlide"
      />
      <Button
        type="button"
        variant="secondary"
        size="icon"
        :aria-label="t('vivariums.framing.zoom_in')"
        @click="zoomBy(ZOOM_STEP)"
      >
        <Plus />
      </Button>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-3">
        <VivariumMini :vivarium="{ ...props.vivarium, framing }" class="size-14" />
        <span class="text-muted-foreground">{{ t('vivariums.framing.preview') }}</span>
      </div>
      <Button type="button" variant="ghost" @click="reset">
        <RotateCcw />{{ t('vivariums.framing.reset') }}
      </Button>
    </div>

    <DialogFooter>
      <Button type="button" variant="secondary" @click="emit('close')">
        {{ t('vivariums.framing.cancel') }}
      </Button>
      <Button type="submit" :disabled="processing || !frame">
        {{ t('vivariums.framing.submit') }}
      </Button>
    </DialogFooter>
  </form>
</template>
