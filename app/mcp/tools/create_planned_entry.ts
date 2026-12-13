import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { reuseNames } from '#mcp/tools/log_entry_input'
import { checkInhabitantId } from '#mcp/tools/inhabitant_input'
import { RoutineService } from '#services/routine_service'
import {
  assistantPlannedEntry,
  localDateSchema,
  templateFieldsSchema,
  validatePlannedEntry,
} from '#mcp/tools/routine_input'

/**
 * A new planned entry of a vivarium, with the rules of the "Plan" window
 * (docs/features/15-routine.md).
 */
export function registerCreatePlannedEntry(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'create_planned_entry',
    {
      title: 'Create a planned entry',
      description: `Plans a log entry to make once on a tank, with or without a date (e.g. an extra maintenance of the pump next Saturday, add 6 neon tetras). The fields of its category are all optional: what is missing is entered when it is done. Without dueOn, it has no date. The comment is copied into the log entry when it is done; the instructions are only shown with it, never copied. ${reuseNames}`,
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        ...templateFieldsSchema,
        dueOn: localDateSchema.optional().describe('Date, today or later; none by default'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ vivariumId, dueOn, ...template }) =>
      runTool(context, 'create_planned_entry', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'record')
        checkInhabitantId(context, template.inhabitantId)
        const data = await validatePlannedEntry(context, vivarium, { ...template, dueOn })
        const service = await app.container.make(RoutineService)
        const entry = await service.createPlannedEntry(vivarium, data)
        return assistantPlannedEntry(context, vivarium, entry.id)
      })
  )
}
