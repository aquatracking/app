import { assistantInstant } from '#mcp/context'
import type { I18n } from '@adonisjs/i18n'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { AgendaItem } from '#services/agenda_service'
import AssistantPlannedEntryTransformer from '#transformers/assistant_planned_entry_transformer'
import AssistantRecurringTaskTransformer from '#transformers/assistant_recurring_task_transformer'

/**
 * A line of the agenda as sent to an assistant
 * (docs/features/15-routine.md, "list_agenda"), with the id and the name
 * of its vivarium: a recurring task at its next due date, or projected
 * ("projected": true, without the instructions of its task), a planned entry, a tracked measure due, stale or
 * due later today (status null, with its due date),
 * or the codes of the tracked measures of a vivarium due on a day.
 */
export default class AssistantAgendaItemTransformer extends BaseTransformer<AgendaItem> {
  constructor(
    resource: AgendaItem,
    protected timezone: string,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    const item = this.resource
    const vivarium = { vivariumId: item.vivarium.id, vivariumName: item.vivarium.name }
    switch (item.kind) {
      case 'recurring':
      case 'projection': {
        const task = new AssistantRecurringTaskTransformer(
          item.view,
          this.timezone,
          this.i18n
        ).toObject()
        const projected = item.kind === 'projection'
        return {
          kind: 'recurring',
          ...vivarium,
          projected,
          recurringTask: projected ? { ...task, instructions: null } : task,
        }
      }
      case 'planned':
        return {
          kind: 'planned',
          ...vivarium,
          plannedEntry: new AssistantPlannedEntryTransformer(item.view, this.i18n).toObject(),
        }
      case 'measure':
        return {
          kind: 'measure',
          ...vivarium,
          code: item.measure.code,
          status: item.measure.dueStatus,
          ...(item.measure.dueStatus === null &&
            item.measure.dueAt && { dueAt: assistantInstant(item.measure.dueAt, this.timezone) }),
          ...(item.staleInDays !== null && { staleInDays: item.staleInDays }),
        }
      case 'measures':
        return { kind: 'measures', ...vivarium, codes: item.codes }
    }
  }
}
