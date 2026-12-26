import { DateTime } from 'luxon'
import { compose } from '@adonisjs/core/helpers'
import { RecurringTaskSchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import Inhabitant from '#models/inhabitant'
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import type { DoseUnit, LogCategory, Movement } from '#catalog/log_categories'

/**
 * Forms of a recurrence (docs/features/15-routine.md, ADR 0013), mirrored
 * by the CHECK constraints of "recurring_tasks".
 */
export const FREQUENCIES = ['day', 'week', 'month'] as const
export type Frequency = (typeof FREQUENCIES)[number]

/**
 * Largest interval of each frequency: a year at most.
 */
export const MAX_INTERVALS: Record<Frequency, number> = { day: 365, week: 52, month: 12 }

/**
 * Ranks of a day of the week in a month: first to fourth, and last (-1).
 */
export const MONTH_WEEKS = [1, 2, 3, 4, -1] as const

/**
 * ISO days of the week: 1 is Monday, 7 is Sunday.
 */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const

/**
 * The rhythm of a recurring task: every N days; every N weeks, on some
 * days of the week; every N months, on a day of the month or on a rank of
 * a day of the week ("the first Saturday").
 */
export interface Recurrence {
  frequency: Frequency
  interval: number
  weekdays: number[] | null
  monthDay: number | null
  monthWeek: number | null
}

/**
 * The period of a recurring task, local dates ("YYYY-MM-DD"): its dates
 * align on the start, and stop at the end, included, when there is one.
 */
export interface Period {
  startsOn: string
  endsOn: string | null
}

/**
 * A local date as a Luxon date at midnight in UTC: calendar arithmetic,
 * without time zone.
 */
function calendar(date: string) {
  return DateTime.fromISO(date, { zone: 'utc' })
}

function isoDate(date: DateTime) {
  return date.toISODate()!
}

/**
 * Number of days from one local date to another.
 */
export function daysBetween(from: string, to: string) {
  return Math.round(calendar(to).diff(calendar(from), 'days').days)
}

export function addDays(date: string, days: number) {
  return isoDate(calendar(date).plus({ days }))
}

/**
 * The dates of a recurrence that fall in the months, weeks or days its
 * start retains, in order, from the period of "lower" on (some may be
 * before it): an endless sequence.
 */
function* candidates(recurrence: Recurrence, start: DateTime, lower: DateTime) {
  const { interval } = recurrence
  /**
   * The first index of a retained period at or after the given one.
   */
  const retained = (index: number) => Math.max(0, Math.ceil(index / interval) * interval)

  if (recurrence.frequency === 'day') {
    for (let k = retained(Math.round(lower.diff(start, 'days').days)); ; k += interval) {
      yield start.plus({ days: k })
    }
  }

  if (recurrence.frequency === 'week') {
    /**
     * The week starts on Monday.
     */
    const firstMonday = start.startOf('week')
    const weekdays = [...(recurrence.weekdays ?? [])].sort((a, b) => a - b)
    const lowerWeek = Math.round(lower.startOf('week').diff(firstMonday, 'days').days / 7)
    for (let k = retained(lowerWeek); ; k += interval) {
      const monday = firstMonday.plus({ weeks: k })
      for (const weekday of weekdays) {
        yield monday.plus({ days: weekday - 1 })
      }
    }
  }

  const monthIndex = (date: DateTime) => date.year * 12 + date.month - 1
  const firstMonth = monthIndex(start)
  for (let k = retained(monthIndex(lower) - firstMonth); ; k += interval) {
    const month = start.startOf('month').plus({ months: k })
    const days = month.daysInMonth!
    if (recurrence.monthDay !== null) {
      /**
       * A day the month does not have is its last one.
       */
      yield month.set({ day: Math.min(recurrence.monthDay, days) })
    } else {
      const weekday = recurrence.weekdays![0]
      const first = 1 + ((weekday - month.weekday + 7) % 7)
      const rank = recurrence.monthWeek!
      const day = rank === -1 ? first + 7 * Math.floor((days - first) / 7) : first + 7 * (rank - 1)
      yield month.set({ day })
    }
  }
}

/**
 * Last year of a local date: after it, a date is written "+010000-…",
 * which sorts before "9999-…" as a text, so a loop bounded by a text
 * comparison would never end.
 */
const LAST_YEAR = 9999

/**
 * The dates of the recurrence from a local date on, included, within the
 * period, in order: endless without an end date, up to the last year of
 * a local date.
 */
export function* occurrences(recurrence: Recurrence, period: Period, from: string) {
  const start = calendar(period.startsOn)
  const end = period.endsOn === null ? null : calendar(period.endsOn)
  const lower = DateTime.max(calendar(from), start)
  for (const date of candidates(recurrence, start, lower)) {
    if ((end && date > end) || date.year > LAST_YEAR) {
      return
    }
    if (date >= lower) {
      yield isoDate(date)
    }
  }
}

/**
 * The first date of the recurrence on or after a local date, null when
 * none is left before the end.
 */
export function firstOccurrence(recurrence: Recurrence, period: Period, from: string) {
  for (const date of occurrences(recurrence, period, from)) {
    return date
  }
  return null
}

/**
 * Longest gap between two dates of a recurrence, with a margin: twelve
 * months, or 52 weeks and some days.
 */
const LONGEST_GAP_DAYS = 400

/**
 * The last date of the recurrence on or before a local date, null when
 * there is none from the start.
 */
export function lastOccurrence(recurrence: Recurrence, period: Period, until: string) {
  let last: string | null = null
  for (const date of occurrences(recurrence, period, addDays(until, -LONGEST_GAP_DAYS))) {
    if (date > until) {
      break
    }
    last = date
  }
  return last
}

/**
 * The period started one interval earlier, at the beginning of its day,
 * week or month: its dates keep their alignment, and at least one of them
 * falls before the start.
 */
function withPreviousDate({ frequency, interval }: Recurrence, period: Period): Period {
  const start = calendar(period.startsOn).startOf(frequency)
  return { ...period, startsOn: isoDate(start.minus({ [frequency]: interval })) }
}

/**
 * The due date of a recurring task, from the local date of its last
 * linked entry (docs/features/15-routine.md, "Échéance"): the first date
 * from the start without one, or when it is before the start; else the
 * date that follows the one the entry did, the nearest date to it, the
 * older of the two on a tie. Null when none is left before the end.
 *
 * The date that would have preceded the start competes for the nearest
 * one, so that an entry far from the first date does not skip it.
 */
export function dueOnOf(recurrence: Recurrence, period: Period, lastDoneOn: string | null) {
  if (lastDoneOn === null || lastDoneOn < period.startsOn) {
    return firstOccurrence(recurrence, period, period.startsOn)
  }
  const before = lastOccurrence(recurrence, withPreviousDate(recurrence, period), lastDoneOn)
  /**
   * An entry long after the end: no date is left.
   */
  if (before === null) {
    return null
  }
  const after = firstOccurrence(recurrence, period, lastDoneOn)
  const done =
    after !== null && daysBetween(lastDoneOn, after) < daysBetween(before, lastDoneOn)
      ? after
      : before
  return firstOccurrence(recurrence, period, addDays(done, 1))
}

/**
 * Mark of a due date against today (docs/features/15-routine.md,
 * "Marque"): upcoming, today or overdue, with the number of days to it or
 * since it, 0 for today.
 */
export type DueMarkStatus = 'upcoming' | 'today' | 'overdue'

export interface DueMark {
  status: DueMarkStatus
  days: number
}

export function dueMarkOf(dueOn: string, today: string): DueMark {
  const days = daysBetween(today, dueOn)
  if (days > 0) {
    return { status: 'upcoming', days }
  }
  return days === 0 ? { status: 'today', days: 0 } : { status: 'overdue', days: -days }
}

/**
 * Where a recurring task stands on a day, for whoever looks at it:
 * "dueOn" is its due date, null once it has ended; "endedOn" the last date
 * of the recurrence before its end, once ended; "canComplete" whether an
 * entry linked today would count for its due date.
 */
export interface TaskState {
  dueOn: string | null
  ended: boolean
  endedOn: string | null
  canComplete: boolean
}

export function taskStateOf(
  recurrence: Recurrence,
  period: Period,
  lastDoneOn: string | null,
  today: string
): TaskState {
  const dueOn = dueOnOf(recurrence, period, lastDoneOn)
  const ended = dueOn === null || (period.endsOn !== null && period.endsOn < today)
  if (ended) {
    return {
      dueOn: null,
      ended,
      endedOn: period.endsOn
        ? (lastOccurrence(recurrence, period, period.endsOn) ?? period.startsOn)
        : null,
      canComplete: false,
    }
  }
  return {
    dueOn,
    ended,
    endedOn: null,
    canComplete:
      today >= period.startsOn &&
      dueOnOf(
        recurrence,
        period,
        lastDoneOn !== null && lastDoneOn > today ? lastDoneOn : today
      ) !== dueOn,
  }
}

/**
 * A recurring task of the routine of a vivarium (docs/CONTEXT.md,
 * "Tâche récurrente"): a template, the fields of a log entry, and a
 * recurrence. Its entries are linked to it ("log_entries.recurring_task_id",
 * ADR 0013). Its due date is computed, never stored.
 */
export default class RecurringTask extends compose(RecurringTaskSchema, withUuidV7) {
  declare category: LogCategory
  declare doseUnit: DoseUnit | null
  declare movement: Movement | null

  /**
   * The inhabitant of a template of the "inhabitants" category, if it
   * names one (docs/features/17-population.md).
   */
  @belongsTo(() => Inhabitant)
  declare inhabitant: BelongsTo<typeof Inhabitant>

  declare frequency: Frequency

  get recurrence(): Recurrence {
    const { frequency, interval, weekdays, monthDay, monthWeek } = this
    return { frequency, interval, weekdays, monthDay, monthWeek }
  }

  get period(): Period {
    return {
      startsOn: this.startsOn.toISODate()!,
      endsOn: this.endsOn?.toISODate() ?? null,
    }
  }

  /**
   * Instant of its last linked entry, when the query read it
   * ("$extras.lastDoneAt", RoutineService), null without any.
   */
  get lastDoneAt(): DateTime | null {
    const value: Date | null | undefined = this.$extras.lastDoneAt
    return value ? DateTime.fromJSDate(value).toUTC() : null
  }

  /**
   * Where it stands for a viewer: the local date of its last linked entry
   * and today, in their time zone.
   */
  stateIn(timezone: string, now: DateTime): TaskState & { lastDoneOn: string | null } {
    const lastDoneOn = this.lastDoneAt?.setZone(timezone).toISODate() ?? null
    const today = now.setZone(timezone).toISODate()!
    return { ...taskStateOf(this.recurrence, this.period, lastDoneOn, today), lastDoneOn }
  }
}
