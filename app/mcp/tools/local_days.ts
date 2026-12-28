import { DateTime } from 'luxon'
import { ToolRefusal } from '#mcp/tool'
import type { AssistantContext } from '#mcp/context'

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * A local day of the user, in their zone, or a refusal.
 */
function localDay(context: AssistantContext, date: string) {
  const day = LOCAL_DATE.test(date) ? DateTime.fromISO(date, { zone: context.timezone }) : null
  if (!day?.isValid) {
    throw new ToolRefusal('E_INVALID_DATE', context.i18n.t('assistant.errors.invalid_date'))
  }
  return day
}

/**
 * The local dates that bound a list of days rather than of instants, "from"
 * and "to" included, with the refusals of "localDayRange".
 */
export function localDates(context: AssistantContext, from?: string, to?: string) {
  localDayRange(context, from, to)
  return { from, to }
}

/**
 * The instants that bound a list filtered by local dates of the user,
 * "from" and "to" included ("YYYY-MM-DD"; docs/features/08-mcp.md): the
 * start of the first day, and of the day after the last. The next day is
 * added in the zone, before its start is taken: a local day lasts 23 to
 * 25 hours, and may not start at midnight.
 */
export function localDayRange(context: AssistantContext, from?: string, to?: string) {
  const start = from === undefined ? undefined : localDay(context, from).startOf('day')
  const end = to === undefined ? undefined : localDay(context, to).plus({ days: 1 }).startOf('day')
  if (start && end && end <= start) {
    throw new ToolRefusal(
      'E_INVALID_DATE_RANGE',
      context.i18n.t('assistant.errors.invalid_date_range')
    )
  }
  return { start: start?.toUTC(), end: end?.toUTC() }
}
