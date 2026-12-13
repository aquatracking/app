import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { reuseNames } from '#mcp/tools/log_entry_input'
import { checkInhabitantId } from '#mcp/tools/inhabitant_input'
import { RoutineService } from '#services/routine_service'
import { AgendaService } from '#services/agenda_service'
import {
  assistantRecurringTask,
  localDateSchema,
  recurrenceSchema,
  templateFieldsSchema,
  validateRecurringTask,
  viewerOf,
} from '#mcp/tools/routine_input'

/**
 * A new recurring task of the routine of a vivarium, with the rules of
 * the "Plan" window (docs/features/15-routine.md).
 */
export function registerCreateRecurringTask(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'create_recurring_task',
    {
      title: 'Create a recurring task',
      description: `Adds a task to the routine of a tank: a log entry to make again and again, on a recurrence (e.g. a water change of 15 L every Sunday, a maintenance of the pump on the first Saturday of the month). The fields of its category are all optional: what is missing is entered when the task is done. Without startsOn, it starts today; endsOn is optional. The comment is copied into the log entry when it is done; the instructions are only shown with it, never copied. ${reuseNames}`,
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        ...templateFieldsSchema,
        recurrence: recurrenceSchema,
        startsOn: localDateSchema
          .optional()
          .describe('First day, today or later; today by default'),
        endsOn: localDateSchema.optional().describe('Last day, optional'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ vivariumId, recurrence, startsOn, endsOn, ...template }) =>
      runTool(context, 'create_recurring_task', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'record')
        checkInhabitantId(context, template.inhabitantId)
        const agenda = await app.container.make(AgendaService)
        const data = await validateRecurringTask(context, vivarium, {
          ...template,
          recurrence,
          startsOn: startsOn ?? agenda.today(viewerOf(context)),
          endsOn,
        })
        const service = await app.container.make(RoutineService)
        const task = await service.createRecurringTask(vivarium, data)
        return assistantRecurringTask(context, vivarium, task.id)
      })
  )
}
