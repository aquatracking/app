import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import type Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import { ReadingService } from '#services/reading_service'
import { LogEntryService } from '#services/log_entry_service'
import { InhabitantService } from '#services/inhabitant_service'
import { AgendaService, type VivariumRoutine } from '#services/agenda_service'
import InhabitantTransformer from '#transformers/inhabitant_transformer'
import { DOSE_UNITS, logCategoriesFor } from '#catalog/log_categories'
import LogCategoryTransformer from '#transformers/log_category_transformer'
import PlannedEntryTransformer from '#transformers/planned_entry_transformer'
import RecurringTaskTransformer from '#transformers/recurring_task_transformer'
import LogProductSuggestionTransformer from '#transformers/log_product_suggestion_transformer'
import MeasureTypeDefinitionTransformer from '#transformers/measure_type_definition_transformer'
import { FREQUENCIES, MAX_INTERVALS, MONTH_WEEKS, WEEKDAYS } from '#models/recurring_task'

/**
 * The data of the windows that write in a vivarium: "Add", "Done", "Plan"
 * and the edition of an entry (docs/features/19-interface-redesign.md,
 * "Fenêtre Ajouter"). The same props on every page that opens one, all
 * absent from the first render: the window loads them when it opens, by a
 * partial reload.
 */
@inject()
export class WindowProps {
  constructor(
    protected readingService: ReadingService,
    protected logEntryService: LogEntryService,
    protected agendaService: AgendaService,
    protected inhabitantService: InhabitantService
  ) {}

  /**
   * @param vivarium The vivarium the window writes in, that the user may
   * view: everything is empty without one, and on an archived one, which
   * has no window.
   * @param routine Its routine, when the page already reads it.
   */
  props(
    { auth, inertia, i18n }: Pick<HttpContext, 'auth' | 'inertia' | 'i18n'>,
    vivarium: Vivarium | undefined,
    routine?: () => Promise<VivariumRoutine>
  ) {
    const user = auth.getUserOrFail()
    const open = vivarium && !vivarium.isArchived ? vivarium : null

    const readRoutine = async () => {
      if (!open) {
        return undefined
      }
      if (routine) {
        return routine()
      }
      const viewer = { timezone: user.timezone, now: DateTime.now(), i18n }
      const [own] = await this.agendaService.routines([open], viewer, { overviews: new Map() })
      return own
    }
    /**
     * Read once for the recurring tasks and the planned entries.
     */
    let read: Promise<ReturnType<typeof routineOptions>> | undefined
    const options = () => (read ??= readRoutine().then((own) => routineOptions(own, i18n.locale)))

    return {
      /**
       * The vivarium these props are those of: on the global agenda, the
       * one of the line whose window is open.
       */
      windowVivariumId: inertia.optional(() => open?.id ?? null),
      readingFields: inertia.optional(async () =>
        MeasureTypeDefinitionTransformer.transform(
          open ? await this.readingService.fieldTypes(open) : []
        )
      ),
      logCategories: inertia.optional(() =>
        LogCategoryTransformer.transform(open ? logCategoriesFor(open.kind) : [])
      ),
      doseUnits: inertia.optional(() => [...DOSE_UNITS]),
      recurrenceOptions: inertia.optional(() => recurrenceOptions()),
      /**
       * The options of the "Completes" field (docs/features/15-routine.md).
       */
      recurringTaskOptions: inertia.optional(async () => {
        const { tasks } = await options()
        return RecurringTaskTransformer.transform(tasks, i18n).useVariant('forOption')
      }),
      plannedEntryOptions: inertia.optional(async () => {
        const { planned } = await options()
        return PlannedEntryTransformer.transform(planned).useVariant('forOption')
      }),
      /**
       * The options of the "Inhabitant" field
       * (docs/features/17-population.md): the current ones by displayed
       * name, the planned ones by displayed name
       * (docs/features/18-planned-inhabitants.md), then the former ones,
       * the most recent departure first.
       */
      inhabitantOptions: inertia.optional(async () => {
        const inhabitants = open ? await this.inhabitantService.list([open.id]) : []
        const { current, planned, former } = this.inhabitantService.sorted(inhabitants, i18n.locale)
        return InhabitantTransformer.transform([...current, ...planned, ...former]).useVariant(
          'forOption'
        )
      }),
      /**
       * The suggestions, each loaded once its category is chosen
       * (docs/features/13-log.md).
       */
      productSuggestions: inertia.optional(async () =>
        LogProductSuggestionTransformer.transform(
          open ? await this.logEntryService.productSuggestions(user, open) : []
        )
      ),
      taskSuggestions: inertia.optional(async () =>
        open ? this.logEntryService.taskSuggestions(user) : []
      ),
    }
  }
}

/**
 * The values a recurrence accepts, as the server checks them, for the
 * "Plan" window (docs/features/15-routine.md).
 */
function recurrenceOptions() {
  return {
    frequencies: [...FREQUENCIES],
    maxIntervals: MAX_INTERVALS,
    monthWeeks: [...MONTH_WEEKS],
    weekdays: [...WEEKDAYS],
  }
}

/**
 * The options of the "Completes" field of the form of a log entry, from
 * the routine of a vivarium (docs/features/15-routine.md): its recurring
 * tasks by title, and its planned entries, the due ones first, then by
 * date, then those without date.
 */
function routineOptions(routine: VivariumRoutine | undefined, locale: string) {
  const tasks = [...(routine?.tasks ?? [])].sort((one, other) =>
    one.title.localeCompare(other.title, locale)
  )
  const due = (dueOn: string | null, status?: string) =>
    dueOn === null ? 2 : status === 'upcoming' ? 1 : 0
  const planned = [...(routine?.planned ?? [])].sort(
    (one, other) =>
      due(one.entry.dueDate, one.mark?.status) - due(other.entry.dueDate, other.mark?.status) ||
      (one.entry.dueDate ?? '').localeCompare(other.entry.dueDate ?? '') ||
      one.title.localeCompare(other.title, locale)
  )
  return { tasks, planned }
}
