import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { LogEntryService } from '#services/log_entry_service'

/**
 * The products and the tasks already entered, as the entry form suggests
 * them on this vivarium (docs/features/13-log.md).
 */
export function registerListLogSuggestions(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_log_suggestions',
    {
      title: 'List log suggestions',
      description:
        "Returns the product names and the maintenance tasks already entered in the log of the user's tanks, from the most recently used. Each product comes with the dose and unit last used on this tank, or the unit alone when it was only dosed on another tank. Call it before create_log_entry or update_log_entry to reuse an existing name as is.",
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId }) =>
      runTool(context, 'list_log_suggestions', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        const service = await app.container.make(LogEntryService)
        const user = context.app.user
        return {
          products: await service.productSuggestions(user, vivarium),
          tasks: await service.taskSuggestions(user),
        }
      })
  )
}
