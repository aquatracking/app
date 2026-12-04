import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { ToolRefusal, findVivarium, runTool } from '#mcp/tool'
import { CHART_RANGES, MeasureSeriesService } from '#services/measure_series_service'
import AssistantSeriesTransformer from '#transformers/assistant_series_transformer'

/**
 * A series sent to an assistant keeps its raw values up to 200 measures,
 * then is aggregated into 100 intervals at most: lighter than a chart,
 * which draws up to one point per pixel, without intervals of only one or
 * two measures just above the limit.
 */
const ASSISTANT_SERIES_POINTS = 200
const ASSISTANT_SERIES_INTERVALS = 100

/**
 * The series of a type over a range, computed like its chart but
 * aggregated beyond 200 measures (docs/features/08-mcp.md).
 */
export function registerGetSeries(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'get_series',
    {
      title: 'Get a series',
      description:
        "Returns the evolution of a parameter of a tank over a range: raw points when the range has at most 200 measures, otherwise at most 100 intervals with average, min, max and count. Instants are given in UTC and in the user's local time. Also returns statistics of the range (min, max, average, last value, largest variation) and the target range and alert limits of the tracked parameter (null when no longer tracked).",
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        type: z.string().describe('Parameter code, e.g. "ph"'),
        range: z.enum(CHART_RANGES).describe('24h, 7d, 30d, 3m, 6m, 1y or all'),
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
          maxPoints: ASSISTANT_SERIES_POINTS,
          maxIntervals: ASSISTANT_SERIES_INTERVALS,
          targetRange: types.trackedMeasure?.targetRange ?? null,
        })
        return AssistantSeriesTransformer.transform(
          series,
          types.measureType,
          context.timezone,
          context.i18n
        )
      })
  )
}
