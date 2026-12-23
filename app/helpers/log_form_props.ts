import { DateTime } from 'luxon'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import type { LogEntryService } from '#services/log_entry_service'
import type { AgendaService, VivariumRoutine } from '#services/agenda_service'
import type { InhabitantService } from '#services/inhabitant_service'
import InhabitantTransformer from '#transformers/inhabitant_transformer'
import { DOSE_UNITS, logCategoriesFor } from '#catalog/log_categories'
import LogCategoryTransformer from '#transformers/log_category_transformer'
import LogProductSuggestionTransformer from '#transformers/log_product_suggestion_transformer'
import PlannedEntryTransformer from '#transformers/planned_entry_transformer'
import RecurringTaskTransformer from '#transformers/recurring_task_transformer'

/**
 * The options of the "Completes" field of the form of a log entry, from
 * the routine of a vivarium (docs/features/15-routine.md): its recurring
 * tasks by title, and its planned entries, the due ones first, then by
 * date, then those without date. None on an archived vivarium, which has
 * no form.
 */
export function routineOptions(routine: VivariumRoutine | undefined, locale: string) {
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

/**
 * The options of the "Inhabitant" field of the form of a log entry
 * (docs/features/17-population.md): the inhabitants of the vivariums, the
 * current ones by displayed name, the planned ones by displayed name
 * (docs/features/18-planned-inhabitants.md), then the former ones, the most recent
 * departure first, in one query whatever their number. None on an
 * archived vivarium, which has no form.
 */
export async function inhabitantOptions(
  service: InhabitantService,
  vivariums: Vivarium[],
  locale: string
) {
  const inhabitants = await service.list(
    vivariums.filter((vivarium) => !vivarium.isArchived).map(({ id }) => id)
  )
  const { current, planned, former } = service.sorted(inhabitants, locale)
  return InhabitantTransformer.transform([...current, ...planned, ...former]).useVariant(
    'forOption'
  )
}

/**
 * Props of the form of a log entry, on the pages that open it: the activity,
 * the dashboard and the charts (docs/features/13-log.md). The categories
 * that apply to the vivarium and the units of a dose; the suggestions of
 * products and of tasks are absent from the first render, each loaded by
 * a partial reload once its category is chosen. The recurring tasks and
 * the planned entries of the vivarium, for the "Completes" field
 * (docs/features/15-routine.md), read once, and not again by the partial
 * reload of the suggestions; by "routine" when the page already reads
 * it. The inhabitants of the vivarium, for the "Inhabitant" field
 * (docs/features/17-population.md). None on an archived vivarium, which
 * has no form.
 */
export function logFormProps(
  { inertia, i18n }: Pick<HttpContext, 'inertia' | 'i18n'>,
  services: { log: LogEntryService; agenda: AgendaService; inhabitants: InhabitantService },
  user: User,
  vivarium: Vivarium,
  routine?: () => Promise<VivariumRoutine | undefined>
) {
  let options: Promise<ReturnType<typeof routineOptions>> | undefined
  const read = vivarium.isArchived
    ? async () => undefined
    : (routine ??
      (async () => {
        const [own] = await services.agenda.routines(
          [vivarium],
          { timezone: user.timezone, now: DateTime.now(), i18n },
          { overviews: new Map() }
        )
        return own
      }))
  const loadOptions = () => (options ??= read().then((own) => routineOptions(own, i18n.locale)))

  return {
    logCategories: LogCategoryTransformer.transform(logCategoriesFor(vivarium.kind)),
    doseUnits: [...DOSE_UNITS],
    productSuggestions: inertia.optional(async () =>
      LogProductSuggestionTransformer.transform(
        await services.log.productSuggestions(user, vivarium)
      )
    ),
    taskSuggestions: inertia.optional(() => services.log.taskSuggestions(user)),
    recurringTaskOptions: async () => {
      const { tasks } = await loadOptions()
      return RecurringTaskTransformer.transform(tasks, i18n).useVariant('forOption')
    },
    plannedEntryOptions: async () => {
      const { planned } = await loadOptions()
      return PlannedEntryTransformer.transform(planned).useVariant('forOption')
    },
    inhabitantOptions: () => inhabitantOptions(services.inhabitants, [vivarium], i18n.locale),
  }
}
