import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import { inhabitantOptions, routineOptions } from '#helpers/log_form_props'
import { ReadingService } from '#services/reading_service'
import { LogEntryService } from '#services/log_entry_service'
import { InhabitantService } from '#services/inhabitant_service'
import { AgendaService, type Viewer } from '#services/agenda_service'
import { DOSE_UNITS, LOG_CATEGORY_DEFINITIONS } from '#catalog/log_categories'
import { agendaSlices, agendaSliceProps, recurrenceOptions } from '#helpers/agenda_props'
import VivariumTransformer from '#transformers/vivarium_transformer'
import LogCategoryTransformer from '#transformers/log_category_transformer'
import AgendaItemTransformer from '#transformers/agenda_item_transformer'
import PlannedEntryTransformer from '#transformers/planned_entry_transformer'
import RecurringTaskTransformer from '#transformers/recurring_task_transformer'
import LogProductSuggestionTransformer from '#transformers/log_product_suggestion_transformer'
import MeasureTypeDefinitionTransformer from '#transformers/measure_type_definition_transformer'

/**
 * The global agenda (docs/features/15-routine.md): what is due, then the
 * days of the agenda, of all the vivariums in service the user owns or
 * is a member of, in a constant number of queries whatever their number
 * (docs/data-model.md). The lines act on their vivarium, with the windows
 * of its "To do" page: each vivarium comes with what they need.
 */
@inject()
export default class AgendaController {
  constructor(
    protected agendaService: AgendaService,
    protected readingService: ReadingService,
    protected logEntryService: LogEntryService,
    protected inhabitantService: InhabitantService
  ) {}

  async index({ auth, request, inertia, i18n }: HttpContext) {
    const user = auth.getUserOrFail()
    const viewer: Viewer = { timezone: user.timezone, now: DateTime.now(), i18n }
    const vivariums = await Vivarium.query()
      .withScopes((scopes) => scopes.accessibleBy(user))
      .withScopes((scopes) => scopes.active())
      .orderBy('name', 'asc')

    /**
     * Read once for what is due and the "Completes" field, and only when
     * a prop needs it: not by the partial reload of a slice.
     */
    let loaded: ReturnType<AgendaService['routines']> | undefined
    const routines = () => (loaded ??= this.agendaService.routines(vivariums, viewer))
    const options = async () => {
      const all = await routines()
      const each = all.map((routine) => routineOptions(routine, i18n.locale))
      return {
        tasks: each.flatMap(({ tasks }) => tasks),
        planned: each.flatMap(({ planned }) => planned),
      }
    }
    /**
     * The suggestions of the form of a log entry or of the "Plan" window,
     * for the vivarium it is open on ("?vivarium=").
     */
    const suggested = vivariums.find(({ id }) => id === request.qs().vivarium)
    let readingCodes: ReturnType<ReadingService['fieldCodesOf']> | undefined
    const fieldCodes = () => (readingCodes ??= this.readingService.fieldCodesOf(vivariums))

    return inertia.render('agenda/index', {
      vivariums: async () => {
        const codes = await fieldCodes()
        for (const vivarium of vivariums) {
          vivarium.$extras.readingCodes = codes.get(vivarium.id)
        }
        return VivariumTransformer.transform(vivariums, user).useVariant('forAgenda')
      },
      today: this.agendaService.today(viewer),
      agendaEmpty: async () => this.agendaService.isEmpty(await routines(), viewer),
      agendaDue: async () =>
        AgendaItemTransformer.transform(
          this.agendaService.due(await routines(), viewer),
          user,
          i18n
        ),
      ...(await agendaSliceProps(
        { inertia, request },
        this.agendaService,
        vivariums,
        user,
        viewer,
        agendaSlices({ request })
      )),
      measureTypes: async () => {
        const codes = await fieldCodes()
        return MeasureTypeDefinitionTransformer.transform(
          this.readingService.definitions([...codes.values()].flat())
        )
      },
      logCategories: LogCategoryTransformer.transform([...LOG_CATEGORY_DEFINITIONS]),
      doseUnits: [...DOSE_UNITS],
      recurrenceOptions: recurrenceOptions(),
      recurringTaskOptions: async () => {
        const { tasks } = await options()
        return RecurringTaskTransformer.transform(tasks, i18n).useVariant('forOption')
      },
      plannedEntryOptions: async () => {
        const { planned } = await options()
        return PlannedEntryTransformer.transform(planned).useVariant('forOption')
      },
      inhabitantOptions: () => inhabitantOptions(this.inhabitantService, vivariums, i18n.locale),
      suggestionsVivariumId: inertia.optional(() => suggested?.id ?? null),
      productSuggestions: inertia.optional(async () =>
        LogProductSuggestionTransformer.transform(
          suggested ? await this.logEntryService.productSuggestions(user, suggested) : []
        )
      ),
      taskSuggestions: inertia.optional(() => this.logEntryService.taskSuggestions(user)),
    })
  }
}
