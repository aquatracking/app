/**
 * The frame of a photo: its part shown in the tank
 * (docs/features/21-tank-shape-and-framing.md). Its center and its size
 * are in fractions of the photo, whose ratio is width ÷ height.
 */
export interface Frame {
  x: number
  y: number
  width: number
  height: number
}

/**
 * The center and the height of a frame: its width comes from the shape of
 * the tank.
 */
export type Framing = Pick<Frame, 'x' | 'y' | 'height'>

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/**
 * The smallest frame is this many times smaller than the largest one.
 */
export const MAX_ZOOM = 6

/**
 * Below this difference, in fractions of the photo, two frames look the same.
 */
const TOLERANCE = 1e-4

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

/**
 * Height of the largest frame with the shape of the tank in a photo.
 */
export function largestHeight(shape: number, photoRatio: number) {
  return Math.min(1, photoRatio / shape)
}

/**
 * The frame shown for a framing: its height is brought within its bounds
 * first, whatever its center, which then moves just enough for the frame
 * to stay in the photo.
 */
export function shownFrame(framing: Framing, shape: number, photoRatio: number): Frame {
  const largest = largestHeight(shape, photoRatio)
  const height = clamp(framing.height, largest / MAX_ZOOM, largest)
  const width = (height * shape) / photoRatio
  return {
    x: clamp(framing.x, width / 2, 1 - width / 2),
    y: clamp(framing.y, height / 2, 1 - height / 2),
    width,
    height,
  }
}

/**
 * The frame shown without any framing: the largest one, centered in width
 * and at the bottom of the photo.
 */
export function defaultFrame(shape: number, photoRatio: number) {
  return shownFrame({ x: 0.5, y: 1, height: 1 }, shape, photoRatio)
}

export function isDefaultFrame(frame: Frame, shape: number, photoRatio: number) {
  const initial = defaultFrame(shape, photoRatio)
  return (['x', 'y', 'height'] as const).every(
    (key) => Math.abs(frame[key] - initial[key]) < TOLERANCE
  )
}

/**
 * Where the whole photo goes for its frame to fill a box.
 */
export function photoBox(frame: Frame, box: Box): Box {
  const width = box.width / frame.width
  const height = box.height / frame.height
  return {
    left: box.left - (frame.x - frame.width / 2) * width,
    top: box.top - (frame.y - frame.height / 2) * height,
    width,
    height,
  }
}

/**
 * The smallest box with the shape of the tank that covers another one,
 * centered on it: a miniature cuts the tank placed there.
 */
export function coveringBox(shape: number, box: Box): Box {
  const width = Math.max(box.width, box.height * shape)
  const height = width / shape
  return {
    left: box.left + (box.width - width) / 2,
    top: box.top + (box.height - height) / 2,
    width,
    height,
  }
}
