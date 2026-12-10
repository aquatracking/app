import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type Vivarium from '#models/vivarium'
import { ToolRefusal, UUID } from '#mcp/tool'
import type { AssistantContext } from '#mcp/context'
import type RecurringTask from '#models/recurring_task'
import type PlannedEntry from '#models/planned_entry'
import { RoutineService } from '#services/routine_service'
import { AgendaService, type Viewer } from '#services/agenda_service'
import { recurringTaskValidator } from '#validators/recurring_task'
import { plannedEntryValidator } from '#validators/planned_entry'
import { FREQUENCIES, MONTH_WEEKS } from '#models/recurring_task'
import { categoryDescription, logFieldsSchema } from '#mcp/tools/log_entry_input'
import AssistantPlannedEntryTransformer from '#transformers/assistant_planned_entry_transformer'
import AssistantRecurringTaskTransformer from '#transformers/assistant_recurring_task_transformer'

/**
 * Arguments shared by the tools of the routine and of the planned
 * entries (docs/features/15-routine.md, "Assistants").
 */

/**
 * The fields of a template: those of a log entry, all optional, which
 * are entered when it is completed.
 */
export const templateFieldsSchema = {
  category: z.string().describe(categoryDescription),
  ...logFieldsSchema,
}

export const localDateSchema = z
  .string()
  .describe('Local date "YYYY-MM-DD" in the user\'s time zone')

/**
 * A recurrence, checked by the application: an unknown frequency or rank
 * is refused in the language of the user.
 */
export const recurrenceSchema = z
  .object({
    frequency: z.string().describe(`One of: ${FREQUENCIES.join(', ')}`),
    interval: z.number().describe('Every N days (1 to 365), weeks (1 to 52) or months (1 to 12)'),
    weekdays: z
      .array(z.number())
      .optional()
      .describe(
        'ISO days of the week, 1 = Monday to 7 = Sunday: one or more for "week", exactly one with monthWeek for "month"'
      ),
    monthDay: z
      .number()
      .optional()
      .describe('Day of the month (1 to 31, the last day of a shorter month) for "month"'),
    monthWeek: z
      .number()
      .optional()
      .describe(
        `Rank of the weekday in the month for "month", one of ${MONTH_WEEKS.join(', ')} (-1 = last), with one weekday`
      ),
  })
  .describe(
    'How the task recurs: every N days; every N weeks on some weekdays; every N months on a day of the month or on the first, second, third, fourth or last weekday of the month'
  )

/**
 * Texts an assistant may replace, never empty: nothing is removed.
 */
export const TEXTS = ['productName', 'task', 'comment'] as const

export type TemplateChanges = Partial<
  Record<'volumeLiters' | 'dose', number> &
    Record<'category' | 'productName' | 'doseUnit' | 'task' | 'comment', string>
>

export function viewerOf(context: AssistantContext): Viewer {
  return { timezone: context.timezone, now: context.now, i18n: context.i18n }
}

export function recurringTaskNotFound(context: AssistantContext) {
  return new ToolRefusal(
    'E_RECURRING_TASK_NOT_FOUND',
    context.i18n.t('assistant.errors.recurring_task_not_found')
  )
}

export function plannedEntryNotFound(context: AssistantContext) {
  return new ToolRefusal(
    'E_PLANNED_ENTRY_NOT_FOUND',
    context.i18n.t('assistant.errors.planned_entry_not_found')
  )
}

/**
 * The checks of an update shared with update_log_entry
 * (docs/features/13-log.md): at least one argument besides the category,
 * which cannot change, a dose with its unit, no text emptied, and the
 * category kept.
 */
export function checkChanges(
  context: AssistantContext,
  changes: Record<string, unknown> & TemplateChanges,
  category: string
) {
  const { i18n } = context
  if (changes.category !== undefined && changes.category !== category) {
    throw new ToolRefusal('E_ROUTINE_CATEGORY', i18n.t('assistant.errors.routine_category'))
  }
  if (
    Object.entries(changes).every(([field, value]) => field === 'category' || value === undefined)
  ) {
    throw new ToolRefusal('E_NOTHING_TO_UPDATE', i18n.t('assistant.errors.log_nothing_to_update'))
  }
  if ((changes.dose === undefined) !== (changes.doseUnit === undefined)) {
    throw new ToolRefusal('E_DOSE_WITH_UNIT', i18n.t('assistant.errors.log_dose_with_unit'))
  }
  const emptied = TEXTS.find((field) => changes[field]?.trim() === '')
  if (emptied) {
    throw new ToolRefusal(
      'E_EMPTY_TEXT',
      i18n.t('assistant.errors.log_empty_text', { field: emptied })
    )
  }
}

/**
 * The template as sent to a validator: numbers as the text of the form
 * fields, an empty text as an absent field, as the form does.
 */
function templateInput(input: TemplateChanges) {
  const text = (value?: number | null) =>
    value === undefined || value === null ? undefined : String(value)
  const filled = (value?: string | null) =>
    value === null || value?.trim() === '' ? undefined : value
  return {
    category: input.category,
    volumeLiters: text(input.volumeLiters),
    dose: text(input.dose),
    productName: filled(input.productName),
    doseUnit: filled(input.doseUnit),
    task: filled(input.task),
    comment: filled(input.comment),
  }
}

/**
 * The template of a recurring task or a planned entry, with the changes
 * sent replacing its values.
 */
export function mergedTemplate(template: RecurringTask | PlannedEntry, changes: TemplateChanges) {
  return {
    category: template.category,
    volumeLiters: changes.volumeLiters ?? template.volumeLiters ?? undefined,
    productName: changes.productName ?? template.productName ?? undefined,
    dose: changes.dose ?? template.dose ?? undefined,
    doseUnit: changes.doseUnit ?? template.doseUnit ?? undefined,
    task: changes.task ?? template.task ?? undefined,
    comment: changes.comment ?? template.comment ?? undefined,
  }
}

/**
 * Validates a recurring task of an assistant with the validator of the
 * "Plan" window: the same rules and messages, in the language of the
 * user.
 */
export function validateRecurringTask(
  context: AssistantContext,
  vivarium: Vivarium,
  input: TemplateChanges & {
    recurrence: z.infer<typeof recurrenceSchema>
    startsOn: string
    endsOn?: string
  },
  task?: RecurringTask
) {
  return recurringTaskValidator.validate(
    {
      ...templateInput(input),
      ...input.recurrence,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
    },
    {
      meta: {
        timezone: context.timezone,
        kind: vivarium.kind,
        edited: task && { category: task.category, ...task.period },
      },
      messagesProvider: context.i18n.createMessagesProvider(),
    }
  )
}

export function validatePlannedEntry(
  context: AssistantContext,
  vivarium: Vivarium,
  input: TemplateChanges & { dueOn?: string },
  entry?: PlannedEntry
) {
  return plannedEntryValidator.validate(
    { ...templateInput(input), dueOn: input.dueOn },
    {
      meta: {
        timezone: context.timezone,
        kind: vivarium.kind,
        editedDueOn: entry ? entry.dueDate : undefined,
      },
      messagesProvider: context.i18n.createMessagesProvider(),
    }
  )
}

/**
 * The recurring task of the vivarium with this id, or "task not found":
 * also for an id that is not a UUID or of another vivarium.
 */
export async function findRecurringTask(context: AssistantContext, vivarium: Vivarium, id: string) {
  const service = await app.container.make(RoutineService)
  const task = UUID.test(id) ? await service.findRecurringTask(vivarium, id) : null
  if (!task) {
    throw recurringTaskNotFound(context)
  }
  return task
}

export async function findPlannedEntry(context: AssistantContext, vivarium: Vivarium, id: string) {
  const service = await app.container.make(RoutineService)
  const entry = UUID.test(id) ? await service.findPlannedEntry(vivarium, id) : null
  if (!entry) {
    throw plannedEntryNotFound(context)
  }
  return entry
}

/**
 * The recurring task as sent back after a change, read again with its
 * last linked entry.
 */
export async function assistantRecurringTask(
  context: AssistantContext,
  vivarium: Vivarium,
  id: string
) {
  const task = await findRecurringTask(context, vivarium, id)
  const agenda = await app.container.make(AgendaService)
  return new AssistantRecurringTaskTransformer(
    agenda.taskView(task, viewerOf(context)),
    context.timezone,
    context.i18n
  ).toObject()
}

export async function assistantPlannedEntry(
  context: AssistantContext,
  vivarium: Vivarium,
  id: string
) {
  const entry = await findPlannedEntry(context, vivarium, id)
  const agenda = await app.container.make(AgendaService)
  return new AssistantPlannedEntryTransformer(
    agenda.plannedView(entry, viewerOf(context)),
    context.i18n
  ).toObject()
}
