import { UUID } from '#mcp/tool'
import { pageQs } from '#helpers/page_qs'
import type Vivarium from '#models/vivarium'
import { MEASURE_TYPES } from '#catalog/measure_types'
import type { HttpContext } from '@adonisjs/core/http'
import { CHART_RANGES } from '#services/measure_series_service'
import { activityQs, requestedActivity, type ActivityContext } from '#helpers/activity_context'

/**
 * Tabs of the "To do" page of a vivarium in the query string
 * (docs/features/15-routine.md): the agenda without one, or for an
 * unknown one.
 */
export const TODO_TABS = ['agenda', 'routine', 'planned'] as const
export type TodoTab = (typeof TODO_TABS)[number]

export function todoTab(value: unknown): TodoTab {
  return TODO_TABS.find((tab) => tab === value) ?? 'agenda'
}

/**
 * The tabs of the settings of a vivarium, each a page, as "from=settings"
 * designates them.
 */
const SETTINGS_ROUTES = {
  general: 'vivariums.edit',
  tracked_measures: 'tracked_measures.index',
  devices: 'devices.index',
  members: 'vivarium_members.index',
} as const

type Context = Pick<HttpContext, 'request' | 'response'>

/**
 * What a window created: the types of the reading, or the category of the
 * entry of the log.
 */
type Created = { types: string[] } | { category: string }

interface WindowReturn {
  /**
   * The page of the vivarium to go to when "from" designates none.
   */
  otherwise: 'dashboard' | 'todo' | 'activity'
  created?: Created
  /**
   * The inhabitant deleted with the change, whose page no longer exists
   * (docs/features/18-planned-inhabitants.md, "Renoncer").
   */
  deletedInhabitantId?: string | null
}

/**
 * After a change made in a window, redirects to the page it was opened on
 * (docs/features/19-interface-redesign.md, "Routes et pages"). "from"
 * designates it by a value of a fixed list, never by a URL, with what the
 * page shows: "dashboard"; "chart" ("chart", the code of its parameter,
 * and "range"); "todo" ("tab"); "activity" ("activity", its encoded
 * context); "population"; "inhabitant" ("inhabitant", its id, and
 * "page"); "settings" ("tab"); "agenda", the global one. The address is
 * built here, on the vivarium of the change.
 */
export function redirectFromWindow(
  ctx: Context,
  vivarium: Vivarium,
  { otherwise, created, deletedInhabitantId }: WindowReturn
) {
  const { request } = ctx
  const params = { id: vivarium.id }
  const from = request.input('from')

  if (from === 'agenda') {
    return redirect(ctx).toRoute('agenda.index')
  }
  if (from === 'population') {
    return redirect(ctx).toRoute('inhabitants.index', params)
  }
  if (from === 'inhabitant') {
    const inhabitantId = request.input('inhabitant')
    if (typeof inhabitantId === 'string' && UUID.test(inhabitantId)) {
      if (inhabitantId === deletedInhabitantId) {
        return redirect(ctx).toRoute('inhabitants.index', params)
      }
      /**
       * What was just created is at the start of the entries.
       */
      const qs = created ? {} : pageQs({ page: request.input('page') })
      return redirect(ctx).toRoute('inhabitants.show', { ...params, inhabitantId }, { qs })
    }
  }
  if (from === 'chart') {
    const type = MEASURE_TYPES.find(({ code }) => code === request.input('chart'))
    const range = CHART_RANGES.find((value) => value === request.input('range'))
    if (type) {
      const qs = range ? { range } : {}
      return redirect(ctx).toRoute('charts.show', { ...params, code: type.code }, { qs })
    }
  }
  if (from === 'settings') {
    const tab = request.input('tab')
    if (typeof tab === 'string' && Object.hasOwn(SETTINGS_ROUTES, tab)) {
      return redirect(ctx).toRoute(SETTINGS_ROUTES[tab as keyof typeof SETTINGS_ROUTES], params)
    }
  }

  const page = (['dashboard', 'todo', 'activity'] as const).find((name) => name === from)
  switch (page ?? otherwise) {
    case 'dashboard':
      return redirect(ctx).toRoute('vivariums.show', params)
    case 'todo': {
      const tab = page ? todoTab(request.input('tab')) : 'agenda'
      const qs = tab === 'agenda' ? {} : { tab }
      return redirect(ctx).toRoute('todo.index', params, { qs })
    }
    case 'activity':
      return redirectToActivity(ctx, vivarium, created)
  }
}

/**
 * Redirects to the activity page, in the context the change was made
 * from ("activity"): same tab, filters and date, or the whole activity
 * without one. After a creation, to the start of the list, with the tab
 * and the filter only when they show what was created.
 */
export function redirectToActivity(ctx: Context, vivarium: Vivarium, created?: Created) {
  const context = requestedActivity(ctx.request)
  const shown =
    context && (created ? shows(context, created) && { ...context, date: null } : context)
  return redirect(ctx).toRoute(
    'activity.index',
    { id: vivarium.id },
    { qs: shown ? activityQs(shown) : {} }
  )
}

function shows({ tab, type, category }: ActivityContext, created: Created) {
  return 'types' in created
    ? (tab === 'all' || tab === 'readings') &&
        category === null &&
        (type === null || created.types.includes(type))
    : (tab === 'all' || tab === 'log') &&
        type === null &&
        (category === null || category === created.category)
}

/**
 * "withQs(false)": the raw query string of the change, which
 * "forwardQueryString" (config/app.ts) would forward, stays out.
 */
function redirect({ response }: Context) {
  return response.redirect().withQs(false)
}
