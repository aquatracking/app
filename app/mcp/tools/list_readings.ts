import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { localDayRange } from '#mcp/tools/local_days'
import { ReadingService } from '#services/reading_service'
import AssistantReadingTransformer from '#transformers/assistant_reading_transformer'

/**
 * The readings of a vivarium, 20 readings per page, optionally filtered
 * by type and by local dates (docs/features/08-mcp.md).
 */
export function registerListReadings(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_readings',
    {
      title: 'List readings',
      description:
        'Returns the readings of a tank from the most recent, 20 per page. A reading is the set of values measured at the same minute; its "measuredAt.utc" identifies it for update_reading. Its "note" is null without one. Filter by a parameter code (e.g. "ph") to get only its values, and by local dates of the user ("from" and "to" included, "YYYY-MM-DD") to find a reading quickly.',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        type: z.string().optional().describe('Parameter code, e.g. "ph", "kh", "temperature"'),
        from: z.string().optional().describe('First local day included, "YYYY-MM-DD"'),
        to: z.string().optional().describe('Last local day included, "YYYY-MM-DD"'),
        page: z.number().int().min(1).optional().describe('Page number, from 1'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId, type, from, to, page }) =>
      runTool(context, 'list_readings', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        const { start, end } = localDayRange(context, from, to)
        const service = await app.container.make(ReadingService)
        const { readings, meta } = await service.history(vivarium, {
          page: page ?? 1,
          code: type ?? null,
          from: start?.toUTC(),
          to: end?.toUTC(),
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
