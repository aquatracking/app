import type { DateTime } from 'luxon'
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

/**
 * Schedule of a tracked measure, in days (docs/features/14-measure-schedule.md):
 * after how long it is to be measured again ("measureEveryDays") and
 * after how long its last value no longer tells the state of the
 * vivarium ("staleAfterDays"). Each is optional, from 1 to 365, the first
 * at most equal to the second.
 */
export interface Schedule {
  measureEveryDays: number | null
  staleAfterDays: number | null
}

export const SCHEDULE_DURATIONS = ['measureEveryDays', 'staleAfterDays'] as const

export const NO_SCHEDULE: Schedule = { measureEveryDays: null, staleAfterDays: null }

export const MIN_SCHEDULE_DAYS = 1
export const MAX_SCHEDULE_DAYS = 365

/**
 * Level of a tracked measure against its schedule (docs/CONTEXT.md,
 * "Niveau").
 */
export type DueStatus = 'due' | 'stale'

/**
 * When a tracked measure is to be measured again ("dueAt") and its level
 * ("dueStatus"), none for both on an archived vivarium.
 */
export interface Due {
  dueAt: DateTime | null
  dueStatus: DueStatus | null
}

export const NOT_DUE: Due = { dueAt: null, dueStatus: null }

/**
 * The due date and the level of a tracked measure at an instant, from
 * the instant of its last value, null without any measure. A day lasts
 * 24 hours, whatever the time zone: the owner, the members and an
 * assistant see the same level at the same moment.
 *
 * Stale once the last value is as old as "staleAfterDays"; else due once
 * it is as old as "measureEveryDays", or without any measure: there is
 * no value that could be stale.
 */
export function dueOf(schedule: Schedule, lastMeasuredAt: DateTime | null, now: DateTime): Due {
  const after = (days: number | null) =>
    days !== null && lastMeasuredAt ? lastMeasuredAt.toUTC().plus({ hours: 24 * days }) : null
  const dueAt = after(schedule.measureEveryDays)
  const staleAt = after(schedule.staleAfterDays)
  if (staleAt && now >= staleAt) {
    return { dueAt, dueStatus: 'stale' }
  }
  const due = schedule.measureEveryDays !== null && (dueAt === null || now >= dueAt)
  return { dueAt, dueStatus: due ? 'due' : null }
}

export default class TrackedMeasure extends compose(TrackedMeasureSchema, withUuidV7) {
  @belongsTo(() => MeasureType)
  declare measureType: BelongsTo<typeof MeasureType>

  get targetRange(): TargetRange {
    const { alertMin, targetMin, targetMax, alertMax } = this
    return { alertMin, targetMin, targetMax, alertMax }
  }

  get schedule(): Schedule {
    const { measureEveryDays, staleAfterDays } = this
    return { measureEveryDays, staleAfterDays }
  }
}
