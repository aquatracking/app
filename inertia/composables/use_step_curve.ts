/**
 * The number of an inhabitant after one of its entries.
 */
export interface StepPoint {
  occurredAt: string
  count: number
}

/**
 * The staircase of the number of an inhabitant
 * (docs/features/19-interface-redesign.md, "Population"), shared by the
 * large curve and the small one: on a real time axis, from the first
 * entry to "end", the number stays the same until the next entry. In
 * percent, from the left and from the top, for a drawing stretched to its
 * container; the vertical axis goes from 0 to "max".
 */
export function stepCurve(points: StepPoint[], end: number, max: number) {
  const start = Date.parse(points[0].occurredAt)
  const topOf = (count: number) => 100 - (count / (max || 1)) * 100
  // All the entries at the instant of the end: a single step, then a line
  const leftOf = (instant: number) =>
    Math.min(100, Math.max(0, ((instant - start) / Math.max(end - start, 1)) * 100))

  const steps = points.map((point) => ({
    left: leftOf(Date.parse(point.occurredAt)),
    top: topOf(point.count),
  }))
  const line =
    steps
      .map(({ left, top }, index) =>
        index === 0
          ? `M${left.toFixed(2)} ${top.toFixed(2)}`
          : `H${left.toFixed(2)}V${top.toFixed(2)}`
      )
      .join('') + 'H100'
  return { steps, line, area: `${line}V100H0Z` }
}

/**
 * The marks of an axis that starts at 0, all integers, 6 at most: the
 * last one is the top of the axis.
 */
export function countTicks(max: number) {
  const INTERVALS = 5
  let step = 1
  for (let power = 1; step * INTERVALS < max; power *= 10) {
    step = [power, 2 * power, 5 * power].find((size) => size * INTERVALS >= max) ?? step
  }
  const last = Math.max(1, Math.ceil(max / step))
  return Array.from({ length: last + 1 }, (_, index) => index * step)
}

/**
 * Side of its point on which a text stands, so as not to leave the frame.
 */
export type TextAlign = 'start' | 'center' | 'end'

/**
 * The texts that fit on a line of a width in pixels, without touching
 * each other nor leaving it: the first ones given win. Their own width is
 * estimated, as the server draws them too: they never move at hydration.
 * What fits at a width fits at any larger one.
 */
export function placeTexts<Item extends { left: number; text: string }>(
  items: Item[],
  width: number,
  fits: (item: Item, from: number, to: number) => boolean = () => true
) {
  const CHARACTER = 6.6
  const GAP = 4
  const placed: (Item & { align: TextAlign; from: number; to: number })[] = []
  for (const item of items) {
    const at = (item.left / 100) * width
    const size = item.text.length * CHARACTER
    const align: TextAlign = at - size / 2 < 0 ? 'start' : at + size / 2 > width ? 'end' : 'center'
    const from = align === 'start' ? at : align === 'end' ? at - size : at - size / 2
    const to = from + size
    const free = placed.every((other) => to + GAP <= other.from || from >= other.to + GAP)
    if (free && fits(item, (from / width) * 100, (to / width) * 100)) {
      placed.push({ ...item, align, from, to })
    }
  }
  return placed
}
