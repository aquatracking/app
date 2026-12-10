import vine from '@vinejs/vine'
import { DateTime } from 'luxon'

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Whether a text is a valid local date, "YYYY-MM-DD".
 */
export function isLocalDate(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    LOCAL_DATE.test(value) &&
    DateTime.fromISO(value, { zone: 'utc' }).isValid
  )
}

type Options = {
  /**
   * IANA time zone of the user, whose today is the earliest date.
   */
  timezone: (meta: any) => string
  /**
   * Date already saved, accepted unchanged without being checked again.
   */
  kept: (meta: any) => string | null
}

/**
 * A local date without time ("YYYY-MM-DD"), today or later in the time
 * zone of the user when it is new (docs/features/15-routine.md): a date
 * sent back unchanged is not checked again.
 */
export const localDate = vine.createRule((value, options: Options, field) => {
  if (typeof value !== 'string') {
    return
  }
  if (!isLocalDate(value)) {
    field.report('The {{ field }} field must be a date', 'date', field)
    return
  }
  if (value === options.kept(field.meta)) {
    return
  }
  const today = DateTime.now().setZone(options.timezone(field.meta)).toISODate()!
  if (value < today) {
    field.report('The {{ field }} field cannot be in the past', 'localDate.past', field)
  }
})
