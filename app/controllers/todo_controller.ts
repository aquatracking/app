import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { todoTab } from '#helpers/routine_return'
import { logFormProps } from '#helpers/log_form_props'
import { ReadingService } from '#services/reading_service'
import { LogEntryService } from '#services/log_entry_service'
import { InhabitantService } from '#services/inhabitant_service'
import { AgendaService, type Viewer } from '#services/agenda_service'
import { agendaSlices, agendaSliceProps, recurrenceOptions } from '#helpers/agenda_props'
import VivariumTransformer from '#transformers/vivarium_transformer'
import AgendaItemTransformer from '#transformers/agenda_item_transformer'
import PlannedEntryTransformer from '#transformers/planned_entry_transformer'
import RecurringTaskTransformer from '#transformers/recurring_task_transformer'
import MeasureTypeDefinitionTransformer from '#transformers/measure_type_definition_transformer'

/**
 * The "To do" page of a vivarium (docs/features/15-routine.md): its
 * agenda, its routine and its planned entries, one tab each
 * ("?tab="), for its owner and its members, archived vivarium included,
 * without due date then. The days of the agenda come 4 weeks at a time,
 * the next ones by a partial reload that adds them ("?slice="); a live
 * update reads again all those shown at once ("?slices=N").
 */
@inject()
export default class TodoController {
  constructor(
    protected agendaService: AgendaService,
    protected readingService: ReadingService,
    protected logEntryService: LogEntryService,
    protected inhabitantService: InhabitantService
  ) {}

  async index({ params, auth, bouncer, request, inertia, i18n }: HttpContext) {
    const vivarium = await Vivarium.query()
      .where('id', params.id)
      .withScopes((scopes) => scopes.withSharing())
      .firstOrFail()
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const viewer: Viewer = { timezone: user.timezone, now: DateTime.now(), i18n }
    const archived = vivarium.isArchived
    const tab = todoTab(request.qs().tab)
    const withAgenda = tab === 'agenda' && !archived

    /**
     * Read once for the lists, what is due and the "Completes" field,
     * and only when a prop needs it: not by the partial reload of a
     * slice of the agenda.
     */
    let loaded: ReturnType<AgendaService['routines']> | undefined
    const routine = async () => {
      loaded ??= this.agendaService.routines([vivarium], viewer, {
        overviews: withAgenda ? undefined : new Map(),
      })
      const [own] = await loaded
      return own
    }

    return inertia.render('todo/index', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forDashboard'),
      tab,
      today: this.agendaService.today(viewer),
      recurringTasks: async () => {
        const { tasks } = await routine()
        return RecurringTaskTransformer.transform(
          this.agendaService.routineOrder(tasks, viewer),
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
      agendaEmpty: async () =>
        withAgenda ? this.agendaService.isEmpty([await routine()], viewer) : true,
      agendaDue: async () =>
        withAgenda
          ? AgendaItemTransformer.transform(
              this.agendaService.due([await routine()], viewer),
              user,
              i18n
            )
          : [],
      ...(await agendaSliceProps(
        { inertia, request },
        this.agendaService,
        [vivarium],
        user,
        viewer,
        withAgenda ? agendaSlices({ request }) : null
      )),
      readingFields: async () =>
        MeasureTypeDefinitionTransformer.transform(
          archived ? [] : await this.readingService.fieldTypes(vivarium)
        ),
      recurrenceOptions: recurrenceOptions(),
      ...logFormProps(
        { inertia, i18n },
        {
          log: this.logEntryService,
          agenda: this.agendaService,
          inhabitants: this.inhabitantService,
        },
        user,
        vivarium,
        routine
      ),
    })
  }
}
