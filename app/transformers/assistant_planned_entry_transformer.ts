import type { I18n } from '@adonisjs/i18n'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { PlannedView } from '#services/agenda_service'
import { LOG_FIELDS, findLogCategory } from '#catalog/log_categories'
import { assistantMark } from '#transformers/assistant_recurring_task_transformer'

/**
 * A planned entry as sent to an assistant (docs/features/15-routine.md,
 * "Assistants"): its template, with the displayed name of its inhabitant
 * (docs/features/17-population.md), its instructions, its title, its date
 * ("YYYY-MM-DD", null
 * without one) and its mark, none on an archived vivarium.
 */
export default class AssistantPlannedEntryTransformer extends BaseTransformer<PlannedView> {
  constructor(
    resource: PlannedView,
    protected i18n: I18n,
    protected archived = false
  ) {
    super(resource)
  }

  toObject() {
    const { entry, mark, title } = this.resource
    const own = findLogCategory(entry.category)!.fields
    return {
      id: entry.id,
      category: { code: entry.category, label: this.i18n.t(`log.categories.${entry.category}`) },
      ...this.pick(
        entry,
        LOG_FIELDS.filter((field) => field in own)
      ),
      ...(entry.category === 'inhabitants' && {
        inhabitantName: entry.inhabitant?.displayName ?? null,
      }),
      comment: entry.comment,
      instructions: entry.instructions,
      title,
      dueOn: entry.dueDate,
      ...assistantMark(this.archived ? null : mark),
    }
  }
}
