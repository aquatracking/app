import type User from '#models/user'
import type { I18n } from '@adonisjs/i18n'
import { iso } from '#helpers/instants'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { AgendaItem } from '#services/agenda_service'
import VivariumTransformer from '#transformers/vivarium_transformer'
import PlannedEntryTransformer from '#transformers/planned_entry_transformer'
import RecurringTaskTransformer from '#transformers/recurring_task_transformer'

/**
 * A line of the agenda (docs/features/15-routine.md), with its vivarium
 * as the sidebar shows it: a recurring task at its due date or projected,
 * a planned entry, a tracked measure due, stale or due later today with
 * the instants of its last value and of its due date and the days until
 * it is stale, or the tracked measures of
 * a vivarium due on a day. A projection is shown without the
 * instructions of its task, and has neither mark nor "Done". On an archived vivarium, a task or a planned
 * entry has neither mark nor "Done". Transformed here rather than by nesting
 * transformers: the lines of a day would be deeper than transformers
 * resolve.
 */
export default class AgendaItemTransformer extends BaseTransformer<AgendaItem> {
  constructor(
    resource: AgendaItem,
    protected viewer: User,
    protected i18n: I18n,
    protected archived = false
  ) {
    super(resource)
  }

  toObject() {
    const item = this.resource
    const vivarium = new VivariumTransformer(item.vivarium, this.viewer).forNavigation()
    switch (item.kind) {
      case 'recurring':
      case 'projection': {
        const task = new RecurringTaskTransformer(item.view, this.i18n, this.archived).toObject()
        return {
          kind: item.kind,
          vivarium,
          task:
            item.kind === 'projection'
              ? { ...task, instructions: null, mark: null, canComplete: false }
              : task,
          entry: null,
          measure: null,
          codes: null,
        }
      }
      case 'planned':
        return {
          kind: item.kind,
          vivarium,
          task: null,
          entry: new PlannedEntryTransformer(item.view, this.archived).toObject(),
          measure: null,
          codes: null,
        }
      case 'measure':
        return {
          kind: item.kind,
          vivarium,
          task: null,
          entry: null,
          measure: {
            code: item.measure.code,
            dueStatus: item.measure.dueStatus,
            lastMeasuredAt: item.measure.lastMeasuredAt && iso(item.measure.lastMeasuredAt),
            dueAt: item.measure.dueAt && iso(item.measure.dueAt),
            staleInDays: item.staleInDays,
          },
          codes: null,
        }
      case 'measures':
        return {
          kind: item.kind,
          vivarium,
          task: null,
          entry: null,
          measure: null,
          codes: item.codes,
        }
    }
  }
}
