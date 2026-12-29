import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { localDayRange } from '#mcp/tools/local_days'
import { LogEntryService } from '#services/log_entry_service'
import { categoryDescription } from '#mcp/tools/log_entry_input'
import AssistantLogEntryTransformer from '#transformers/assistant_log_entry_transformer'

/**
 * The log of a vivarium as its page lists it, 20 local days per page,
 * optionally filtered by category and by local dates
 * (docs/features/13-log.md).
 */
export function registerListLogEntries(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_log_entries',
    {
      title: 'List log entries',
      description:
        'Returns the log of a tank, what was done to it (water changes, top-offs, products added, maintenance, pruning, notes), from the most recent entry, 20 local days per page. The "id" of an entry identifies it for update_log_entry, and those of its "photos" give their images with get_photo. Filter by category, and by local dates of the user ("from" and "to" included, "YYYY-MM-DD").',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        category: z.string().optional().describe(categoryDescription),
        from: z.string().optional().describe('First local day included, "YYYY-MM-DD"'),
        to: z.string().optional().describe('Last local day included, "YYYY-MM-DD"'),
        page: z.number().int().min(1).optional().describe('Page number, from 1'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId, category, from, to, page }) =>
      runTool(context, 'list_log_entries', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        const { start, end } = localDayRange(context, from, to)
        const service = await app.container.make(LogEntryService)
        const result = await service.list(vivarium, {
          timezone: context.timezone,
          page: page ?? 1,
          category: category ?? null,
          from: start,
          to: end,
        })
        return {
          page: result.currentPage,
          lastPage: result.lastPage,
          totalDays: result.totalDays,
          entries: AssistantLogEntryTransformer.transform(
            result.entries,
            vivarium,
            context.timezone,
            context.i18n
          ),
        }
      })
  )
}
