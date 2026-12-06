import { z } from 'zod'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { LogEntryService } from '#services/log_entry_service'
import { localDateTime, localDateTimeSchema } from '#mcp/tools/reading_input'
import {
  assistantLogEntry,
  categoryDescription,
  logFieldsSchema,
  reuseNames,
  validateLogEntry,
} from '#mcp/tools/log_entry_input'

/**
 * A new entry of the log, with the rules of the entry form and the user
 * of the connected app as its author (docs/features/13-log.md).
 */
export function registerCreateLogEntry(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'create_log_entry',
    {
      title: 'Create a log entry',
      description: `Records in the log of a tank something done to it: a water change, a top-off, a product added, a maintenance, a pruning or a note. Each category has its own fields; a field of another category is refused. Without occurredAt, the entry is dated now. ${reuseNames}`,
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        category: z.string().describe(categoryDescription),
        occurredAt: localDateTimeSchema.optional(),
        ...logFieldsSchema,
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ vivariumId, occurredAt, ...fields }) =>
      runTool(context, 'create_log_entry', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'record')
        const data = await validateLogEntry(context, vivarium, {
          ...fields,
          occurredAt: occurredAt ?? localDateTime(DateTime.now(), context.timezone),
        })
        const service = await app.container.make(LogEntryService)
        const entry = await service.create(vivarium, context.app.user, data)
        return assistantLogEntry(context, service, vivarium, entry.id)
      })
  )
}
