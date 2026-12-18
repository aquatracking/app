import type { I18n } from '@adonisjs/i18n'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { recurrenceSummary } from '#helpers/routine_labels'
import type { TaskView } from '#services/agenda_service'

/**
 * A recurring task of the routine (docs/features/15-routine.md): its
 * template, its instructions and its title, its recurrence and its summary, its dates
 * ("YYYY-MM-DD"), the local date of its last linked entry and where it
 * stands for the viewer, and the displayed name of its inhabitant, which
 * the pages of the population link to its page. On an archived vivarium,
 * neither due date, nor mark, nor "Done".
 */
export default class RecurringTaskTransformer extends BaseTransformer<TaskView> {
  constructor(
    resource: TaskView,
    protected i18n: I18n,
    protected archived = false
  ) {
    super(resource)
  }

  toObject() {
    const { task, state, mark } = this.resource
    const { period } = task
    return {
      ...this.forOption(),
      ...this.pick(task, [
        'volumeLiters',
        'dose',
        'doseUnit',
        'quantity',
        'comment',
        'instructions',
        'frequency',
        'interval',
        'weekdays',
        'monthDay',
        'monthWeek',
      ]),
      inhabitantName: task.inhabitant?.displayName ?? null,
      summary: recurrenceSummary(task.recurrence, period, this.i18n),
      startsOn: period.startsOn,
      endsOn: period.endsOn,
      lastDoneOn: state.lastDoneOn,
      endedOn: state.endedOn,
      dueOn: this.archived ? null : state.dueOn,
      mark: this.archived ? null : mark,
      canComplete: !this.archived && state.canComplete,
    }
  }

  /**
   * A task as an option of the "Completes" field of a log entry: what its
   * preselection compares, the inhabitant it fixes
   * (docs/features/17-population.md), and whether it has ended.
   */
  forOption() {
    const { task, state, title } = this.resource
    return {
      ...this.pick(task, [
        'id',
        'vivariumId',
        'category',
        'productName',
        'task',
        'inhabitantId',
        'movement',
      ]),
      title,
      ended: state.ended,
    }
  }
}
