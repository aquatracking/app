import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import { MeasureTypeCatalog } from '#catalog/measure_types'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { DeviceService } from '#services/device_service'
import { MeasureSeriesService } from '#services/measure_series_service'
import AssistantDeviceTransformer from '#transformers/assistant_device_transformer'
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
        'Returns a tank, its tracked parameters in display order and its sensors. Each parameter: unit, allowed decimals, bounds of plausibility, last value with its date and source (manual reading, or device with the name of the sensor), variation (from the previous measure, or over 24 hours when variationPeriod is "day" for a value of a sensor), target range and alert limits (null bounds are missing), status of the last value (on_target, watch, alert, or null without any bound or value), and schedule: measureEveryDays (how often it is to be measured again) and staleAfterDays (after how long its last value is too old to tell the state of the tank), null when not set, dueAt (last value plus measureEveryDays, null without one of them) and dueStatus (due: to be measured again; stale: last value too old; null otherwise). dueAt and dueStatus are null on an archived tank. A reading accepts only these parameters. Each sensor: name, whether it is disabled, date and result of its last send with the reasons of its refusals. Sensors are read-only for an assistant.',
      inputSchema: z.object({ vivariumId: z.string().describe('Id from list_vivariums') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId }) =>
      runTool(context, 'get_vivarium', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        await vivarium.load('owner')
        const seriesService = await app.container.make(MeasureSeriesService)
        const tiles = await seriesService.tiles(vivarium, {
          timezone: context.timezone,
          now: context.now,
        })
        const catalog = await app.container.make(MeasureTypeCatalog)
        const deviceService = await app.container.make(DeviceService)
        const devices = await deviceService.list(vivarium)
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
          devices: AssistantDeviceTransformer.transform(devices, context.timezone, context.i18n),
        }
      })
  )
}
