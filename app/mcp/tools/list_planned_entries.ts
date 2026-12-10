import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { AgendaService } from '#services/agenda_service'
import { viewerOf } from '#mcp/tools/routine_input'
import AssistantPlannedEntryTransformer from '#transformers/assistant_planned_entry_transformer'

/**
 * The planned entries of a vivarium (docs/features/15-routine.md): those
 * with a date by date, then those without. No mark on an archived
 * vivarium.
 */
export function registerListPlannedEntries(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_planned_entries',
    {
      title: 'List planned entries',
      description:
        'Lists the planned entries of a tank: actions to do once, with or without a date (e.g. add 6 neon tetras), each with its template (category, fields, comment copied into the log entry), its instructions (shown only, never copied), its title, its date ("YYYY-MM-DD" or null) and its mark: upcoming, today or overdue, with the days overdue. A planned entry is completed by create_log_entry with plannedEntryId, which replaces it by the log entry.',
      inputSchema: z.object({ vivariumId: z.string().describe('Id from list_vivariums') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId }) =>
      runTool(context, 'list_planned_entries', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        const agenda = await app.container.make(AgendaService)
        const viewer = viewerOf(context)
        const [routine] = await agenda.routines([vivarium], viewer, { overviews: new Map() })
        return {
          plannedEntries: AssistantPlannedEntryTransformer.transform(
            agenda.plannedOrder(routine.planned, viewer),
            context.i18n,
            vivarium.isArchived
          ),
        }
      })
  )
}
