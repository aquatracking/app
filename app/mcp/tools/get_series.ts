import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { ToolRefusal, findVivarium, runTool } from '#mcp/tool'
import { CHART_RANGES, MeasureSeriesService } from '#services/measure_series_service'
import AssistantSeriesTransformer from '#transformers/assistant_series_transformer'

/**
 * The series of a type over a range, as its chart shows it
 * (docs/features/08-mcp.md).
 */
export function registerGetSeries(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'get_series',
    {
      title: 'Get a series',
      description:
        'Returns the evolution of a parameter of a tank over a range, as its chart: raw points (UTC instants) when there are at most 500, otherwise intervals with average, min, max and count. Also returns statistics of the range (min, max, average, last value, largest variation).',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        type: z.string().describe('Parameter code, e.g. "ph"'),
        range: z.enum(CHART_RANGES).describe('7d, 30d, 3m, 6m, 1y or all'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId, type, range }) =>
      runTool(context, 'get_series', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        const service = await app.container.make(MeasureSeriesService)
        const types = await service.chartTypes(vivarium, type)
        if (!types) {
          throw new ToolRefusal(
            'E_MEASURE_TYPE_NOT_FOUND',
            context.i18n.t('assistant.errors.measure_type_not_found')
          )
        }
        const series = await service.series(vivarium, types.measureType, range, {
          timezone: context.timezone,
        })
        return AssistantSeriesTransformer.transform(series, types.measureType, context.i18n)
      })
  )
}
