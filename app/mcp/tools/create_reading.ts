import { z } from 'zod'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { ReadingService } from '#services/reading_service'
import AssistantReadingTransformer from '#transformers/assistant_reading_transformer'
import {
  localDateTime,
  localDateTimeSchema,
  noteSchema,
  validateReading,
  valuesSchema,
} from '#mcp/tools/reading_input'

/**
 * A new reading, with the rules of the reading form
 * (docs/features/06-measures.md, 08-mcp.md).
 */
export function registerCreateReading(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'create_reading',
    {
      title: 'Create a reading',
      description:
        'Records a new reading on a tank: one value per tracked parameter, all at the same minute. Without measuredAt, the reading is dated now. Refused when a parameter already has a value at that minute: use update_reading instead. An optional note keeps what the figures do not say; at a minute that already has other parameters, it is added to their note. Values must be within the bounds and decimals given by get_vivarium.',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        measuredAt: localDateTimeSchema.optional(),
        values: valuesSchema,
        note: noteSchema.optional(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ vivariumId, measuredAt, values, note }) =>
      runTool(context, 'create_reading', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'record')
        const data = await validateReading(context, vivarium, {
          measuredAt: measuredAt ?? localDateTime(DateTime.now(), context.timezone),
          values,
          note,
        })
        const service = await app.container.make(ReadingService)
        await service.create(vivarium, data)
        const reading = await service.find(vivarium, data.measuredAt.startOf('minute'))
        return AssistantReadingTransformer.transform(reading!, context.timezone, context.i18n)
      })
  )
}
