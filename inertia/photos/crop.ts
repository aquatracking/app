/**
 * The part of a photo that is kept, in fractions of the photo once
 * oriented, from its top left corner (docs/features/22-gallery.md,
 * "Recouper").
 */
export interface Crop {
  x: number
  y: number
  width: number
  height: number
}

export const WHOLE_PHOTO: Crop = { x: 0, y: 0, width: 1, height: 1 }

/** The smallest side of the rectangle. */
const MIN_SIDE = 0.1

/**
 * What a gesture moves on each axis: the start or the end of the
 * rectangle, or neither.
 */
export interface Grip {
  x: 'start' | 'end' | null
  y: 'start' | 'end' | null
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

/**
 * Moves one end of a side, or the whole side, within the photo.
 */
function moveSide(start: number, size: number, grip: Grip['x'], by: number) {
  const end = start + size
  if (grip === 'start') {
    const moved = clamp(start + by, 0, end - MIN_SIDE)
    return { start: moved, size: end - moved }
  }
  if (grip === 'end') {
    return { start, size: clamp(end + by, start + MIN_SIDE, 1) - start }
  }
  return { start, size }
}

export function resizeCrop(crop: Crop, grip: Grip, right: number, down: number): Crop {
  const across = moveSide(crop.x, crop.width, grip.x, right)
  const along = moveSide(crop.y, crop.height, grip.y, down)
  return { x: across.start, y: along.start, width: across.size, height: along.size }
}

export function moveCrop(crop: Crop, right: number, down: number): Crop {
  return {
    ...crop,
    x: clamp(crop.x + right, 0, 1 - crop.width),
    y: clamp(crop.y + down, 0, 1 - crop.height),
  }
}

/**
 * The rectangle as the server accepts it, without the errors of the
 * additions: at least a tenth of the photo, and within it. Null for the
 * whole photo, which is not cropped.
 */
export function cropToSend(crop: Crop): Crop | null {
  const round = (value: number) => Math.round(value * 1e6) / 1e6
  const side = (start: number, size: number) => {
    const from = clamp(round(start), 0, 1 - MIN_SIDE)
    return { from, size: Math.max(MIN_SIDE, round(Math.min(size, 1 - from))) }
  }
  const across = side(crop.x, crop.width)
  const along = side(crop.y, crop.height)
  if (across.size === 1 && along.size === 1) return null
  return { x: across.from, y: along.from, width: across.size, height: along.size }
}
