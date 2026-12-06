import { DateTime } from 'luxon'
import { ToolRefusal } from '#mcp/tool'
import type { AssistantContext } from '#mcp/context'

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Start of a local day of the user, in their zone, or a refusal.
 */
function startOfLocalDay(context: AssistantContext, date: string) {
  const day = LOCAL_DATE.test(date)
    ? DateTime.fromISO(date, { zone: context.timezone }).startOf('day')
    : null
  if (!day?.isValid) {
    throw new ToolRefusal('E_INVALID_DATE', context.i18n.t('assistant.errors.invalid_date'))
  }
  return day
}

/**
 * The instants that bound a list filtered by local dates of the user,
 * "from" and "to" included ("YYYY-MM-DD"; docs/features/08-mcp.md): the
 * start of the first day, and of the day after the last. The next day is
 * added in the zone: a local day lasts 23 to 25 hours.
 */
export function localDayRange(context: AssistantContext, from?: string, to?: string) {
  const start = from === undefined ? undefined : startOfLocalDay(context, from)
  const end = to === undefined ? undefined : startOfLocalDay(context, to).plus({ days: 1 })
  if (start && end && end <= start) {
    throw new ToolRefusal(
      'E_INVALID_DATE_RANGE',
      context.i18n.t('assistant.errors.invalid_date_range')
    )
  }
  return { start: start?.toUTC(), end: end?.toUTC() }
}
