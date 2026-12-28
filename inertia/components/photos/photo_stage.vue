<script setup lang="ts">
import { reactive, ref, useTemplateRef, watch } from 'vue'

/**
 * The photo in full screen and its gestures (docs/features/22-gallery.md,
 * "Plein écran"): swipe to change photo; pinch, double tap or wheel to
 * zoom around the point touched, then drag to move it. A photo smaller
 * than the screen is not enlarged by itself.
 */
const props = defineProps<{ src: string; label: string }>()
const emit = defineEmits<{ previous: []; next: []; load: []; error: [] }>()

interface Point {
  x: number
  y: number
}

const MAX_ZOOM = 6
const DOUBLE_TAP_ZOOM = 2.5

const zoom = ref(1)
/** From the center of the stage, in pixels. */
const offset = reactive<Point>({ x: 0, y: 0 })
/** How far a swipe has pulled the photo that fits. */
const pull = ref(0)

const stage = useTemplateRef<HTMLElement>('stage')
const image = useTemplateRef<HTMLImageElement>('image')

/** The mouse, or up to two fingers, on the photo. */
const pointers = new Map<number, Point>()
/** Where and when the gesture started, null once a second finger joined. */
let press: (Point & { time: number }) | null = null
let lastTap: (Point & { time: number }) | null = null

watch(
  () => props.src,
  () => {
    zoom.value = 1
    offset.x = offset.y = pull.value = 0
    press = lastTap = null
  }
)

/**
 * Keeps the photo over the stage: it moves no further than its edges.
 */
function place(x: number, y: number) {
  if (!stage.value || !image.value?.naturalWidth) return
  const { clientWidth, clientHeight } = stage.value
  const { naturalWidth, naturalHeight } = image.value
  const fit = Math.min(1, clientWidth / naturalWidth, clientHeight / naturalHeight)
  const farX = Math.max(0, (naturalWidth * fit * zoom.value - clientWidth) / 2)
  const farY = Math.max(0, (naturalHeight * fit * zoom.value - clientHeight) / 2)
  offset.x = Math.min(Math.max(x, -farX), farX)
  offset.y = Math.min(Math.max(y, -farY), farY)
}

/**
 * Zooms while a point, from the center, stays in place.
 */
function zoomBy(factor: number, point: Point = { x: 0, y: 0 }) {
  const before = zoom.value
  zoom.value = Math.min(Math.max(before * factor, 1), MAX_ZOOM)
  const ratio = zoom.value / before
  place(point.x - (point.x - offset.x) * ratio, point.y - (point.y - offset.y) * ratio)
}
defineExpose({ zoomBy })

function fromCenter({ x, y }: Point): Point {
  const box = stage.value!.getBoundingClientRect()
  return { x: x - box.left - box.width / 2, y: y - box.top - box.height / 2 }
}

/** Pixels of a line and of a page, the other units of a wheel. */
const WHEEL_UNITS = [1, 16, 400]

/**
 * A pinch on a trackpad is a wheel with the Ctrl key, in smaller steps.
 */
function onWheel(event: WheelEvent) {
  const pixels = event.deltaY * WHEEL_UNITS[event.deltaMode]
  const point = fromCenter({ x: event.clientX, y: event.clientY })
  zoomBy(Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.002)), point)
}

function grip() {
  const [first, second = first] = [...pointers.values()]
  return {
    center: fromCenter({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }),
    spread: Math.max(Math.hypot(first.x - second.x, first.y - second.y), 1),
  }
}

function onPointerdown(event: PointerEvent) {
  if (event.button !== 0 || pointers.size === 2) return
  stage.value!.setPointerCapture(event.pointerId)
  const point = { x: event.clientX, y: event.clientY }
  pointers.set(event.pointerId, point)
  press = pointers.size === 1 ? { ...point, time: event.timeStamp } : null
  pull.value = 0
}

function onPointermove(event: PointerEvent) {
  if (!pointers.has(event.pointerId)) return
  const before = grip()
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  const after = grip()
  if (zoom.value === 1 && press) {
    pull.value = event.clientX - press.x
    return
  }
  place(offset.x + after.center.x - before.center.x, offset.y + after.center.y - before.center.y)
  zoomBy(after.spread / before.spread, after.center)
}

/** Distances, in pixels, and times, in milliseconds, that tell gestures apart. */
const SWIPE = 50
const TAP_MOVE = 10
const TAP_TIME = 300
const DOUBLE_TAP_MOVE = 40

function onPointerup(event: PointerEvent) {
  if (!press || !pointers.has(event.pointerId)) return
  const right = event.clientX - press.x
  const down = event.clientY - press.y
  const far = Math.hypot(right, down)

  if (zoom.value === 1 && Math.abs(right) > SWIPE && Math.abs(right) > Math.abs(down)) {
    lastTap = null
    if (right > 0) emit('previous')
    else emit('next')
    return
  }
  if (far > TAP_MOVE || event.timeStamp - press.time > TAP_TIME) {
    lastTap = null
    return
  }
  const tap = { x: event.clientX, y: event.clientY, time: event.timeStamp }
  const isDouble =
    lastTap &&
    tap.time - lastTap.time < TAP_TIME &&
    Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < DOUBLE_TAP_MOVE
  lastTap = isDouble ? null : tap
  if (isDouble) zoomBy(zoom.value > 1 ? 1 / zoom.value : DOUBLE_TAP_ZOOM, fromCenter(tap))
}

/**
 * After the end of the gesture, or once the browser took it over.
 */
function release(event: PointerEvent) {
  pointers.delete(event.pointerId)
  press = null
  pull.value = 0
}
</script>

<template>
  <div
    ref="stage"
    class="flex touch-none items-center justify-center overflow-hidden select-none"
    :class="zoom > 1 && 'cursor-grab active:cursor-grabbing'"
    @wheel.prevent="onWheel"
    @pointerdown="onPointerdown"
    @pointermove="onPointermove"
    @pointerup="onPointerup"
    @lostpointercapture="release"
  >
    <img
      ref="image"
      :src="props.src"
      :alt="props.label"
      draggable="false"
      class="pointer-events-none size-full object-scale-down"
      :style="{ transform: `translate(${offset.x + pull}px, ${offset.y}px) scale(${zoom})` }"
      @load="emit('load')"
      @error="emit('error')"
    />
  </div>
</template>
