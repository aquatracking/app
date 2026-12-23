import type Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Tabs of the activity page in the query string
 * (docs/features/20-activity.md): "all", never written there, is also the
 * one of an unknown value.
 */
export const ACTIVITY_TABS = ['all', 'readings', 'log', 'devices'] as const
export type ActivityTab = (typeof ACTIVITY_TABS)[number]

/**
 * What the activity page shows: its tab, the filters of this tab and the
 * most recent day asked for, "YYYY-MM-DD", null for the start of the
 * list. A filter keeps the value of the URL, even unknown: the list is
 * then empty.
 */
export interface ActivityContext {
  tab: ActivityTab
  type: string | null
  category: string | null
  device: string | null
  date: string | null
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * The context of a query string: a filter that is not one of the tab is
 * ignored, "type" wins over "category", a malformed date is ignored.
 */
export function activityContext(
  qs: Record<string, unknown>,
  { hasDevices = true }: { hasDevices?: boolean } = {}
): ActivityContext {
  const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null)
  const asked = ACTIVITY_TABS.find((tab) => tab === qs.tab) ?? 'all'
  const tab = asked === 'devices' && !hasDevices ? 'all' : asked
  const type = tab === 'log' ? null : text(qs.type)
  const date = text(qs.date)
  return {
    tab,
    type,
    category: (tab === 'all' && type === null) || tab === 'log' ? text(qs.category) : null,
    device: tab === 'devices' ? text(qs.device) : null,
    date: date !== null && isDay(date) ? date : null,
  }
}

/**
 * A day of the calendar, from year 1: PostgreSQL has no year 0.
 */
export function isDay(date: string) {
  const time = DAY.test(date) ? new Date(`${date}T00:00:00Z`) : null
  return (
    time !== null &&
    !Number.isNaN(time.getTime()) &&
    time.toISOString().startsWith(date) &&
    !date.startsWith('0000')
  )
}

/**
 * The query string of a context, without what is absent.
 */
export function activityQs({ tab, ...filters }: ActivityContext): Record<string, string> {
  return Object.fromEntries(
    Object.entries({ tab: tab === 'all' ? null : tab, ...filters }).filter(
      (entry): entry is [string, string] => entry[1] !== null
    )
  )
}

/**
 * The context of another tab: the date is kept, with the filters the
 * other tab has. The parameter does not go to nor from the sensors, whose
 * types are not those of the readings.
 */
export function activityOnTab(context: ActivityContext, tab: ActivityTab): ActivityContext {
  if (tab === context.tab) {
    return context
  }
  const type = tab === 'devices' || context.tab === 'devices' ? null : context.type
  return activityContext({ ...context, tab, type })
}

/**
 * The context as the single "activity" parameter of the writing routes,
 * never empty: its presence tells that the change comes from the activity
 * page. The filters never go there under their own names, which are also
 * those of form fields, over which the query string wins.
 */
export function encodeActivity(context: ActivityContext) {
  return new URLSearchParams({ tab: 'all', ...activityQs(context) }).toString()
}

/**
 * The context of the "activity" parameter of a request, read with the
 * rules of the page: never a URL. Null when it is absent.
 */
export function requestedActivity(request: HttpContext['request']) {
  const activity = request.input('activity')
  return typeof activity === 'string'
    ? activityContext(Object.fromEntries(new URLSearchParams(activity)))
    : null
}

/**
 * Redirects to the activity page, in the context the change was made
 * from: same tab, filters and date, or the whole activity without one.
 */
export function redirectToActivity(
  { request, response }: Pick<HttpContext, 'request' | 'response'>,
  vivarium: Vivarium
) {
  const context = requestedActivity(request)
  toActivity(response, vivarium, context ? activityQs(context) : {})
}

/**
 * What was created: the types of the reading, or the category of the
 * entry.
 */
type Created = { types: string[] } | { category: string }

/**
 * After a creation from the activity page, redirects to the start of the
 * list, with the tab and the filter when they show what was created,
 * otherwise to the whole activity. False when it was created from another
 * page: the caller goes back there.
 */
export function redirectToCreated(
  { request, response }: Pick<HttpContext, 'request' | 'response'>,
  vivarium: Vivarium,
  created: Created
) {
  const context = requestedActivity(request)
  if (!context) {
    return false
  }
  const { tab, type, category } = context
  const shown =
    'types' in created
      ? (tab === 'all' || tab === 'readings') &&
        category === null &&
        (type === null || created.types.includes(type))
      : (tab === 'all' || tab === 'log') &&
        type === null &&
        (category === null || category === created.category)
  toActivity(response, vivarium, shown ? activityQs({ ...context, date: null }) : {})
  return true
}

/**
 * "withQs(false)": the raw query string of the change, which
 * "forwardQueryString" (config/app.ts) would forward, stays out.
 */
function toActivity(
  response: HttpContext['response'],
  vivarium: Vivarium,
  qs: Record<string, string>
) {
  response.redirect().withQs(false).toRoute('activity.index', { id: vivarium.id }, { qs })
}
