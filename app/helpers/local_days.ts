import { DateTime } from 'luxon'
import { resolveLocalDateTime } from '#validators/rules/local_date_time'

/**
 * The first instant of a local day, "YYYY-MM-DD", in UTC: the first
 * occurrence of a midnight repeated by the change to winter time, and the
 * first time after a midnight skipped by the change to summer time.
 */
export function localDayStart(day: string, timezone: string) {
  return (
    resolveLocalDateTime(`${day}T00:00`, timezone) ??
    DateTime.fromISO(`${day}T12:00`, { zone: timezone }).startOf('day').toUTC()
  )
}

/**
 * The instants of a local day, "to" excluded: it lasts 23 to 25 hours.
 */
export function localDayBounds(day: string, timezone: string) {
  const next = DateTime.fromISO(day, { zone: 'utc' }).plus({ days: 1 }).toISODate()!
  return { from: localDayStart(day, timezone), to: localDayStart(next, timezone) }
}
