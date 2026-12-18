import { z } from 'zod'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { UUID, findVivarium, runTool } from '#mcp/tool'
import { LogEntryService } from '#services/log_entry_service'
import { localDateTime, localDateTimeSchema } from '#mcp/tools/reading_input'
import {
  assistantLogEntry,
  categoryDescription,
  logFieldsSchema,
  reuseNames,
  validateLogEntry,
} from '#mcp/tools/log_entry_input'
import { plannedEntryNotFound, recurringTaskNotFound } from '#mcp/tools/routine_input'
import { checkInhabitantId } from '#mcp/tools/inhabitant_input'

/**
 * A new entry of the log, with the rules of the entry form and the user
 * of the connected app as its author (docs/features/13-log.md).
 */
export function registerCreateLogEntry(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'create_log_entry',
    {
      title: 'Create a log entry',
      description: `Records in the log of a tank something done to it: a water change, a top-off, a product added, a maintenance, a pruning or a note, or a movement of an inhabitant of its population (an arrival, a birth, a death, a removal or a census, category "inhabitants", with an inhabitantId from list_inhabitants: the number of the inhabitant follows; a new inhabitant is created with create_inhabitant; a planned inhabitant, not arrived yet, only arrives or is born). Each category has its own fields; a field of another category is refused. A movement that would leave a negative number is refused. Without occurredAt, the entry is dated now. To record that a recurring task of the routine or a planned entry is done, send its recurringTaskId (the entry is linked to the task, which moves on to its next due date) or its plannedEntryId (the planned entry is replaced by this entry; an arrival fewer than a planned arrival with a quantity leaves the difference planned, given as remainingPlannedQuantity), never both, with the same category; nothing is prefilled from it. ${reuseNames}`,
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        category: z.string().describe(categoryDescription),
        occurredAt: localDateTimeSchema.optional(),
        ...logFieldsSchema,
        recurringTaskId: z
          .string()
          .optional()
          .describe('Id of the recurring task this entry completes, from list_recurring_tasks'),
        plannedEntryId: z
          .string()
          .optional()
          .describe('Id of the planned entry this entry completes, from list_planned_entries'),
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
        /**
         * An id that is not a UUID cannot be a task nor a planned entry.
         */
        if (fields.recurringTaskId !== undefined && !UUID.test(fields.recurringTaskId)) {
          throw recurringTaskNotFound(context)
        }
        if (fields.plannedEntryId !== undefined && !UUID.test(fields.plannedEntryId)) {
          throw plannedEntryNotFound(context)
        }
        checkInhabitantId(context, fields.inhabitantId)
        const data = await validateLogEntry(context, vivarium, {
          ...fields,
          occurredAt: occurredAt ?? localDateTime(DateTime.now(), context.timezone),
        })
        const service = await app.container.make(LogEntryService)
        const { entry, remainingPlanned } = await service.create(vivarium, context.app.user, data)
        const result = await assistantLogEntry(context, service, vivarium, entry.id)
        return remainingPlanned === null
          ? result
          : { ...result, remainingPlannedQuantity: remainingPlanned }
      })
  )
}
