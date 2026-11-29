import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { ReadingService } from '#services/reading_service'
import AssistantReadingTransformer from '#transformers/assistant_reading_transformer'

/**
 * The history of a vivarium, 20 readings per page, optionally filtered
 * by type (docs/features/08-mcp.md).
 */
export function registerListReadings(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_readings',
    {
      title: 'List readings',
      description:
        'Returns the readings of a tank from the most recent, 20 per page. A reading is the set of values measured at the same minute; its "measuredAt.utc" identifies it for update_reading. Filter by a parameter code (e.g. "ph") to get only its values.',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        type: z.string().optional().describe('Parameter code, e.g. "ph", "kh", "temperature"'),
        page: z.number().int().min(1).optional().describe('Page number, from 1'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId, type, page }) =>
      runTool(context, 'list_readings', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        const service = await app.container.make(ReadingService)
        const { readings, meta } = await service.history(vivarium, {
          page: page ?? 1,
          code: type ?? null,
        })
        return {
          page: meta.currentPage,
          lastPage: meta.lastPage,
          totalReadings: meta.total,
          readings: AssistantReadingTransformer.transform(readings, context.timezone, context.i18n),
        }
      })
  )
}
