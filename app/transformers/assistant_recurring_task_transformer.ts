import type { I18n } from '@adonisjs/i18n'
import { assistantInstant } from '#mcp/context'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { TaskView } from '#services/agenda_service'
import { recurrenceSummary } from '#helpers/routine_labels'
import { LOG_FIELDS, findLogCategory } from '#catalog/log_categories'
import type { DueMark } from '#models/recurring_task'

/**
 * The mark of a due date as sent to an assistant: its status, null
 * without due date, and the days overdue, 0 when not overdue.
 */
export function assistantMark(mark: DueMark | null) {
  return {
    mark: mark?.status ?? null,
    overdueDays: mark?.status === 'overdue' ? mark.days : 0,
  }
}

/**
 * A recurring task as sent to an assistant (docs/features/15-routine.md,
 * "Assistants"): its template, with the displayed name of its inhabitant
 * (docs/features/17-population.md), its instructions, its title, its recurrence and its
 * summary, its dates and whether it has ended, the instant of its last
 * linked entry, its due date ("YYYY-MM-DD" in the time zone of the user)
 * and its mark, none on an archived vivarium.
 */
export default class AssistantRecurringTaskTransformer extends BaseTransformer<TaskView> {
  constructor(
    resource: TaskView,
    protected timezone: string,
    protected i18n: I18n,
    protected archived = false
  ) {
    super(resource)
  }

  toObject() {
    const { task, state, mark, title } = this.resource
    const own = findLogCategory(task.category)!.fields
    const { period } = task
    return {
      id: task.id,
      category: { code: task.category, label: this.i18n.t(`log.categories.${task.category}`) },
      ...this.pick(
        task,
        LOG_FIELDS.filter((field) => field in own)
      ),
      ...(task.category === 'inhabitants' && {
        inhabitantName: task.inhabitant?.displayName ?? null,
      }),
      comment: task.comment,
      instructions: task.instructions,
      title,
      recurrence: this.pick(task, ['frequency', 'interval', 'weekdays', 'monthDay', 'monthWeek']),
      summary: recurrenceSummary(task.recurrence, period, this.i18n),
      startsOn: period.startsOn,
      endsOn: period.endsOn,
      ended: state.ended,
      lastDoneAt: task.lastDoneAt ? assistantInstant(task.lastDoneAt, this.timezone) : null,
      dueOn: this.archived ? null : state.dueOn,
      ...assistantMark(this.archived ? null : mark),
    }
  }
}
