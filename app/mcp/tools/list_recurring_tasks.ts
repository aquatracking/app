import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { AgendaService } from '#services/agenda_service'
import { viewerOf } from '#mcp/tools/routine_input'
import AssistantRecurringTaskTransformer from '#transformers/assistant_recurring_task_transformer'

/**
 * The routine of a vivarium (docs/features/15-routine.md): its recurring
 * tasks in progress by due date, then those that have ended. Neither due
 * date nor mark on an archived vivarium.
 */
export function registerListRecurringTasks(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_recurring_tasks',
    {
      title: 'List recurring tasks',
      description:
        'Lists the routine of a tank: its recurring tasks (e.g. a water change of 15 L every Sunday), each with its template (category, fields, comment copied into the log entry), its instructions (shown only, never copied), its title, its recurrence and its summary in the language of the user, its start and end dates, whether it has ended, the instant of its last linked log entry, its due date ("YYYY-MM-DD" in the user\'s time zone) and its mark: upcoming, today or overdue, with the days overdue. A task moves on when a log entry linked to it is created: create_log_entry with recurringTaskId.',
      inputSchema: z.object({ vivariumId: z.string().describe('Id from list_vivariums') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId }) =>
      runTool(context, 'list_recurring_tasks', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        const agenda = await app.container.make(AgendaService)
        const viewer = viewerOf(context)
        const [routine] = await agenda.routines([vivarium], viewer, { overviews: new Map() })
        return {
          recurringTasks: AssistantRecurringTaskTransformer.transform(
            agenda.routineOrder(routine.tasks, viewer),
            context.timezone,
            context.i18n,
            vivarium.isArchived
          ),
        }
      })
  )
}
