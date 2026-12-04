import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import { MeasureTypeCatalog } from '#catalog/measure_types'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { MeasureSeriesService } from '#services/measure_series_service'
import AssistantTileTransformer from '#transformers/assistant_tile_transformer'
import AssistantVivariumTransformer from '#transformers/assistant_vivarium_transformer'

/**
 * A vivarium and its tracked measures, as its dashboard shows them
 * (docs/features/08-mcp.md).
 */
export function registerGetVivarium(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'get_vivarium',
    {
      title: 'Get a tank',
      description:
        'Returns a tank and its tracked parameters in display order: unit, allowed decimals, bounds of plausibility, last value with its date, variation from the previous measure, target range and alert limits (null bounds are missing), and status of the last value (on_target, watch, alert, or null without any bound or value). A reading accepts only these parameters.',
      inputSchema: z.object({ vivariumId: z.string().describe('Id from list_vivariums') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId }) =>
      runTool(context, 'get_vivarium', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        await vivarium.load('owner')
        const seriesService = await app.container.make(MeasureSeriesService)
        const tiles = await seriesService.tiles(vivarium, { timezone: context.timezone })
        const catalog = await app.container.make(MeasureTypeCatalog)
        return {
          vivarium: AssistantVivariumTransformer.transform(
            vivarium,
            context.timezone,
            context.app.userId
          ),
          trackedMeasures: AssistantTileTransformer.transform(
            tiles,
            catalog,
            context.timezone,
            context.i18n
          ),
        }
      })
  )
}
