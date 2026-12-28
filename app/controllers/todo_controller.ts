import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { todoTab } from '#helpers/window_return'
import { WindowProps } from '#helpers/window_props'
import { AgendaService, type Viewer } from '#services/agenda_service'
import VivariumTransformer from '#transformers/vivarium_transformer'
import AgendaDayTransformer from '#transformers/agenda_day_transformer'
import AgendaItemTransformer from '#transformers/agenda_item_transformer'
import PlannedEntryTransformer from '#transformers/planned_entry_transformer'
import RecurringTaskTransformer from '#transformers/recurring_task_transformer'

/**
 * The "To do" page of a vivarium (docs/features/15-routine.md): its
 * agenda, its routine and its planned entries, one tab each
 * ("?tab="), for its owner and its members, archived vivarium included,
 * without due date then. The agenda comes at once: what is due, the next
 * 7 days, "Later" and the planned entries without date
 * (docs/features/19-interface-redesign.md, "À faire").
 */
@inject()
export default class TodoController {
  constructor(
    protected agendaService: AgendaService,
    protected windowProps: WindowProps
  ) {}

  async index({ params, auth, bouncer, request, inertia, i18n }: HttpContext) {
    const vivarium = await Vivarium.query()
      .where('id', params.id)
      .withScopes((scopes) => scopes.withSharing())
      .preload('cover')
      .firstOrFail()
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const viewer: Viewer = { timezone: user.timezone, now: DateTime.now(), i18n }
    const archived = vivarium.isArchived
    const tab = todoTab(request.qs().tab)
    const withAgenda = tab === 'agenda' && !archived

    /**
     * Read once for the lists, the agenda and the "Completes" field, and
     * only when a prop needs it.
     */
    let loaded: ReturnType<AgendaService['routines']> | undefined
    const routine = async () => {
      loaded ??= this.agendaService.routines([vivarium], viewer, {
        overviews: withAgenda ? undefined : new Map(),
      })
      const [own] = await loaded
      return own
    }
    /**
     * The routine the agenda is made of: none on another tab nor on an
     * archived vivarium, whose agenda is empty.
     */
    const agenda = async () => (withAgenda ? [await routine()] : [])

    return inertia.render('todo/index', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forDashboard'),
      tab,
      today: this.agendaService.today(viewer),
      recurringTasks: async () => {
        const { tasks } = await routine()
        return RecurringTaskTransformer.transform(
          archived
            ? this.agendaService.titleOrder(tasks, viewer)
            : this.agendaService.routineOrder(tasks, viewer),
          i18n,
          archived
        )
      },
      plannedEntries: async () => {
        const { planned } = await routine()
        return PlannedEntryTransformer.transform(
          this.agendaService.plannedOrder(planned, viewer),
          archived
        )
      },
      agendaDue: async () =>
        AgendaItemTransformer.transform(this.agendaService.due(await agenda(), viewer), user, i18n),
      agendaWeek: async () =>
        AgendaDayTransformer.transform(this.agendaService.week(await agenda(), viewer), user, i18n),
      agendaLater: async () =>
        AgendaDayTransformer.transform(
          this.agendaService.later(await agenda(), viewer),
          user,
          i18n
        ),
      agendaUndated: async () =>
        AgendaItemTransformer.transform(this.agendaService.undated(await agenda()), user, i18n),
      agendaEmpty: async () => this.agendaService.isEmpty(await agenda(), viewer),
      ...this.windowProps.props({ auth, inertia, i18n }, vivarium, routine),
    })
  }
}
