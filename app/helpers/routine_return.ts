import { UUID } from '#mcp/tool'
import type Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'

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
 * Redirects back to the page a form of the routine was opened from
 * (docs/features/15-routine.md): the "To do" page of the vivarium
 * ("from=todo", on its tab) or the global agenda ("from=agenda"). "from"
 * only takes these values, never a URL. False for another one: the
 * caller goes back to its own page.
 */
export function redirectToRoutine(
  { request, response }: Pick<HttpContext, 'request' | 'response'>,
  vivarium: Vivarium
) {
  const from = request.input('from')
  if (from === 'agenda') {
    response.redirect().withQs(false).toRoute('agenda.index')
    return true
  }
  if (from === 'todo') {
    const tab = todoTab(request.input('tab'))
    response
      .redirect()
      .withQs(false)
      .toRoute('todo.index', { id: vivarium.id }, { qs: tab === 'agenda' ? {} : { tab } })
    return true
  }
  return false
}

/**
 * Redirects back to the page of the inhabitant a form was opened from
 * (docs/features/17-population.md, "from=inhabitant", its id as
 * "inhabitant"), on the given page of its entries: a page past the last
 * one goes on to the last one. "from" only takes this value, and
 * "inhabitant" an id, never a URL. False otherwise: the caller goes back
 * to its own page.
 */
export function redirectToInhabitant(
  { request, response }: Pick<HttpContext, 'request' | 'response'>,
  vivarium: Vivarium,
  qs: { page?: number } = {}
) {
  const inhabitantId = request.input('inhabitant')
  if (
    request.input('from') !== 'inhabitant' ||
    typeof inhabitantId !== 'string' ||
    !UUID.test(inhabitantId)
  ) {
    return false
  }
  response
    .redirect()
    .withQs(false)
    .toRoute(
      'inhabitants.show',
      { id: vivarium.id, inhabitantId },
      { qs: qs.page ? { page: qs.page } : {} }
    )
  return true
}

/**
 * Redirects back to the population of the vivarium ("from=population")
 * or to the page of an inhabitant ("from=inhabitant"), where its
 * "Planned" section opened a form of the routine
 * (docs/features/17-population.md). False otherwise.
 */
export function redirectToPopulation(
  ctx: Pick<HttpContext, 'request' | 'response'>,
  vivarium: Vivarium
) {
  if (ctx.request.input('from') === 'population') {
    ctx.response.redirect().withQs(false).toRoute('inhabitants.index', { id: vivarium.id })
    return true
  }
  return redirectToInhabitant(ctx, vivarium)
}

/**
 * After a change of the routine or of a planned entry: back to the
 * global agenda ("from=agenda"), to the population or the page of an
 * inhabitant ("from=population", "from=inhabitant"), else to the "To
 * do" page.
 */
export function backToRoutine(ctx: Pick<HttpContext, 'request' | 'response'>, vivarium: Vivarium) {
  if (!redirectToRoutine(ctx, vivarium) && !redirectToPopulation(ctx, vivarium)) {
    ctx.response.redirect().withQs(false).toRoute('todo.index', { id: vivarium.id })
  }
}
