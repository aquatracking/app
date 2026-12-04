import { belongsTo } from '@adonisjs/lucid/orm'
import { compose } from '@adonisjs/core/helpers'
import MeasureType from '#models/measure_type'
import { TrackedMeasureSchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'

/**
 * Target range and alert limits of a tracked measure
 * (docs/features/10-target-ranges.md). Each bound is optional: a missing
 * one (null) does not limit its side. In order: alertMin ≤ targetMin ≤
 * targetMax ≤ alertMax.
 */
export interface TargetRange {
  alertMin: number | null
  targetMin: number | null
  targetMax: number | null
  alertMax: number | null
}

/**
 * The bounds of a target range, from the lowest to the highest.
 */
export const TARGET_BOUNDS = ['alertMin', 'targetMin', 'targetMax', 'alertMax'] as const

export const NO_TARGET_RANGE: TargetRange = {
  alertMin: null,
  targetMin: null,
  targetMax: null,
  alertMax: null,
}

/**
 * Status of the last value of a tracked measure (docs/CONTEXT.md).
 */
export type TargetStatus = 'on_target' | 'watch' | 'alert'

/**
 * The status of a value against a target range, bounds included. None
 * without any bound or without any value.
 */
export function targetStatus(range: TargetRange, value: number | null): TargetStatus | null {
  if (value === null || TARGET_BOUNDS.every((bound) => range[bound] === null)) {
    return null
  }
  const below = (bound: number | null) => bound !== null && value < bound
  const above = (bound: number | null) => bound !== null && value > bound
  if (below(range.alertMin) || above(range.alertMax)) {
    return 'alert'
  }
  if (below(range.targetMin) || above(range.targetMax)) {
    return 'watch'
  }
  return 'on_target'
}

export default class TrackedMeasure extends compose(TrackedMeasureSchema, withUuidV7) {
  @belongsTo(() => MeasureType)
  declare measureType: BelongsTo<typeof MeasureType>

  get targetRange(): TargetRange {
    const { alertMin, targetMin, targetMax, alertMax } = this
    return { alertMin, targetMin, targetMax, alertMax }
  }
}
