export type Dimension = 'length' | 'width' | 'height'

/**
 * Shapes of a tank, length ÷ height: those of the server, which bounds
 * the tank the same way (app/models/vivarium.ts).
 */
export type TankShapes = {
  min: number
  max: number
  default: number
}

/** Frame of the drawing, in pixels: it never gets wider, only centered. */
export const SKETCH = { width: 288, height: 132 }

/** Room kept around the box: its margins, the texts beside and below it. */
const MARGIN = { side: 4, top: 8, bottom: 24 }
const LABEL_WIDTH = 52
const GAP = 9

/** Direction of the depth: right and up, for a depth of 1. */
const DEPTH = { x: 0.383, y: 0.321 }

/** Depth against the mean side of the front face: the default, the bounds. */
const DEPTHS = { default: 0.67, min: 0.3, max: 3 }

/** Narrowest front face with its name on a single line. */
const ONE_LINE_WIDTH = 74

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/**
 * A dimension typed in its field, or null if it is empty or would be
 * refused.
 */
export function dimensionOf(value: string | number) {
  const dimension = Number(value)
  return Number.isInteger(dimension) && dimension >= 1 && dimension <= 1000 ? dimension : null
}

/**
 * Length, height and depth of the box, for a front face of area 1. A
 * missing dimension is deduced from the others.
 */
export function boxProportions(
  { length, width, height }: Record<Dimension, number | null>,
  shapes: TankShapes
) {
  const front = length ?? (height ?? width ?? 1) * shapes.default
  const side = height ?? front / shapes.default
  const shape = clamp(front / side, shapes.min, shapes.max)
  const depth = width ? width / Math.sqrt(front * side) : DEPTHS.default
  return [Math.sqrt(shape), 1 / Math.sqrt(shape), clamp(depth, DEPTHS.min, DEPTHS.max)]
}

/**
 * The box at a scale, and the room it takes with its texts.
 */
function boxAt(scale: number, proportions: number[]) {
  const [length, height, depth] = proportions.map((side) => side * scale)
  const dx = depth * DEPTH.x
  const dy = depth * DEPTH.y
  // The text of the width stands at the right of the middle of its edge
  const widthTop = Math.max(dy / 2 - 2, 14)
  const widthLeft = length + Math.min(1, widthTop / dy) * dx + GAP
  return {
    length,
    height,
    dx,
    dy,
    widthTop,
    widthLeft,
    fullWidth: LABEL_WIDTH + GAP + Math.max(length + dx, widthLeft + LABEL_WIDTH),
    fullHeight: height + dy,
  }
}

/**
 * Drawing of a box in perspective, its front face at the bottom left, as
 * large as the frame allows (docs/features/21-tank-shape-and-framing.md):
 * its faces, the edge of each dimension and where their texts stand.
 */
export function dimensionsSketch(proportions: number[]) {
  const room = {
    width: SKETCH.width - 2 * MARGIN.side,
    height: SKETCH.height - MARGIN.top - MARGIN.bottom,
  }
  let scale = 1
  let tooLarge = 300
  for (let step = 0; step < 20; step++) {
    const middle = (scale + tooLarge) / 2
    const { fullWidth, fullHeight } = boxAt(middle, proportions)
    if (fullWidth <= room.width && fullHeight <= room.height) scale = middle
    else tooLarge = middle
  }

  const box = boxAt(scale, proportions)
  const { length, height, dx, dy } = box
  const left = (SKETCH.width - box.fullWidth) / 2 + LABEL_WIDTH + GAP
  const top = MARGIN.top + (room.height - box.fullHeight) / 2 + dy
  const right = left + length
  const bottom = top + height
  const pointsOf = (...points: [number, number][]) =>
    points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

  return {
    front: { x: left, y: top, width: length, height },
    top: pointsOf([left, top], [right, top], [right + dx, top - dy], [left + dx, top - dy]),
    side: pointsOf(
      [right, top],
      [right + dx, top - dy],
      [right + dx, bottom - dy],
      [right, bottom]
    ),
    edges: {
      length: { x1: left, y1: bottom, x2: right, y2: bottom },
      width: { x1: right, y1: bottom, x2: right + dx, y2: bottom - dy },
      height: { x1: left, y1: top, x2: left, y2: bottom },
    },
    texts: {
      front: { x: left + length / 2, y: top + height / 2, oneLine: length >= ONE_LINE_WIDTH },
      // Centered under its edge, but clear of the text of the width
      length: { x: left + length / 2, y: bottom + 17, right },
      width: { x: left + box.widthLeft, y: bottom - box.widthTop + 11 },
      height: { x: left - GAP, y: top + height / 2 - 3 },
    },
  }
}
