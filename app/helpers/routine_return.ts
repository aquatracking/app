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
 * After a change of the routine or of a planned entry: back to the
 * global agenda ("from=agenda"), else to the "To do" page.
 */
export function backToRoutine(
  ctx: Pick<HttpContext, 'request' | 'response'>,
  vivarium: Vivarium
) {
  if (!redirectToRoutine(ctx, vivarium)) {
    ctx.response.redirect().withQs(false).toRoute('todo.index', { id: vivarium.id })
  }
}
