import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { reuseNames } from '#mcp/tools/log_entry_input'
import { checkInhabitantId } from '#mcp/tools/inhabitant_input'
import { RoutineService } from '#services/routine_service'
import {
  assistantRecurringTask,
  checkChanges,
  clearableTextsSchema,
  findRecurringTask,
  localDateSchema,
  mergedTemplate,
  recurrenceSchema,
  recurringTaskNotFound,
  templateFieldsSchema,
  validateRecurringTask,
} from '#mcp/tools/routine_input'

/**
 * Edits a recurring task without removing anything from it but its
 * comment or its instructions, nor changing its category (docs/features/15-routine.md, as update_log_entry): an
 * argument sent replaces the value, an argument not sent keeps it, the
 * recurrence is replaced as a whole. Its dates sent unchanged are not
 * checked again.
 */
export function registerUpdateRecurringTask(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'update_recurring_task',
    {
      title: 'Update a recurring task',
      description: `Changes a recurring task of the routine of a tank: the fields sent replace those of the task, the others are kept; recurrence is replaced as a whole. Its category cannot be changed, no field or date can be emptied and nothing can be deleted; only comment and instructions are removed, with null (not the comment of a "note"). The comment is copied into the log entry when the task is done; the instructions are only shown with it. dose and doseUnit always go together. ${reuseNames}`,
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        recurringTaskId: z.string().describe('Id of the task, from list_recurring_tasks'),
        ...templateFieldsSchema,
        ...clearableTextsSchema,
        category: templateFieldsSchema.category
          .optional()
          .describe('The category, which cannot change'),
        recurrence: recurrenceSchema.optional(),
        startsOn: localDateSchema.optional().describe('First day; a new one is today or later'),
        endsOn: localDateSchema.optional().describe('Last day; a new one is today or later'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ vivariumId, recurringTaskId, recurrence, startsOn, endsOn, ...changes }) =>
      runTool(context, 'update_recurring_task', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'record')
        checkInhabitantId(context, changes.inhabitantId)
        const task = await findRecurringTask(context, vivarium, recurringTaskId)
        checkChanges(context, { ...changes, recurrence, startsOn, endsOn }, task.category)
        const { period } = task
        const data = await validateRecurringTask(
          context,
          vivarium,
          {
            ...mergedTemplate(task, changes),
            recurrence: recurrence ?? {
              ...task.recurrence,
              weekdays: task.recurrence.weekdays ?? undefined,
              monthDay: task.recurrence.monthDay ?? undefined,
              monthWeek: task.recurrence.monthWeek ?? undefined,
            },
            startsOn: startsOn ?? period.startsOn,
            endsOn: endsOn ?? period.endsOn ?? undefined,
          },
          task
        )
        const service = await app.container.make(RoutineService)
        try {
          await service.updateRecurringTask(vivarium, task, data)
        } catch (error) {
          /**
           * Deleted since it was read.
           */
          if (error instanceof lucidErrors.E_ROW_NOT_FOUND) {
            throw recurringTaskNotFound(context)
          }
          throw error
        }
        return assistantRecurringTask(context, vivarium, task.id)
      })
  )
}
