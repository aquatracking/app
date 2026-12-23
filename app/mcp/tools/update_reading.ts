import { z } from 'zod'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { ToolRefusal, findVivarium, runTool } from '#mcp/tool'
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
 * Edits a reading without removing anything from it
 * (docs/features/08-mcp.md): a value sent replaces or adds one, a value
 * not sent is kept, and there is no way to empty one. Only the note can be
 * deleted (docs/features/20-activity.md). Without a new date, the instant is
 * kept.
 */
export function registerUpdateReading(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'update_reading',
    {
      title: 'Update a reading',
      description:
        'Changes an existing reading of a tank: values sent replace those of the same parameters or are added (tracked parameters only); parameters not sent are kept. newMeasuredAt moves the whole reading. note replaces the note of the reading, null deletes it, and without it the note is kept. No value can be removed and no reading deleted.',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        measuredAt: z
          .string()
          .describe('UTC instant of the reading, its "measuredAt.utc" from list_readings'),
        newMeasuredAt: localDateTimeSchema.optional(),
        values: valuesSchema.optional(),
        note: noteSchema.nullable().optional(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ vivariumId, measuredAt, newMeasuredAt, values = {}, note }) =>
      runTool(context, 'update_reading', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'record')
        if (Object.keys(values).length === 0 && newMeasuredAt === undefined && note === undefined) {
          throw new ToolRefusal(
            'E_NOTHING_TO_UPDATE',
            context.i18n.t('assistant.errors.nothing_to_update')
          )
        }
        if (note?.trim() === '') {
          throw new ToolRefusal('E_BLANK_NOTE', context.i18n.t('assistant.errors.blank_note'))
        }
        const service = await app.container.make(ReadingService)
        const instant = DateTime.fromISO(measuredAt, { setZone: true })
        const reading =
          instant.isValid && /(Z|[+-]\d{2}:\d{2})$/i.test(measuredAt)
            ? await service.find(vivarium, instant.toUTC())
            : null
        if (!reading) {
          throw new ToolRefusal(
            'E_READING_NOT_FOUND',
            context.i18n.t('assistant.errors.reading_not_found')
          )
        }

        const kept = Object.fromEntries(
          reading.measures.map(({ measureType, value }) => [measureType.code, value])
        )
        const data = await validateReading(
          context,
          vivarium,
          {
            measuredAt: newMeasuredAt ?? localDateTime(reading.measuredAt, context.timezone),
            values: { ...kept, ...values },
            note,
          },
          reading
        )
        await service.update(vivarium, reading, data)
        const updated = await service.find(vivarium, data.measuredAt.startOf('minute'))
        return AssistantReadingTransformer.transform(updated!, context.timezone, context.i18n)
      })
  )
}
