import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { reuseNames } from '#mcp/tools/log_entry_input'
import { checkInhabitantId } from '#mcp/tools/inhabitant_input'
import { RoutineService } from '#services/routine_service'
import {
  assistantPlannedEntry,
  checkChanges,
  clearableTextsSchema,
  findPlannedEntry,
  localDateSchema,
  mergedTemplate,
  plannedEntryNotFound,
  templateFieldsSchema,
  validatePlannedEntry,
} from '#mcp/tools/routine_input'

/**
 * Edits a planned entry without removing anything from it but its
 * comment or its instructions, nor changing its category (docs/features/15-routine.md, as update_log_entry): an
 * argument sent replaces the value, an argument not sent keeps it. Its
 * date sent unchanged is not checked again.
 */
export function registerUpdatePlannedEntry(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'update_planned_entry',
    {
      title: 'Update a planned entry',
      description: `Changes a planned entry of a tank: the fields sent replace those of the entry, the others are kept. Its category cannot be changed, no field or date can be emptied and nothing can be deleted; only comment and instructions are removed, with null (not the comment of a "note"). The comment is copied into the log entry when it is done; the instructions are only shown with it. dose and doseUnit always go together. ${reuseNames}`,
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        plannedEntryId: z.string().describe('Id of the planned entry, from list_planned_entries'),
        ...templateFieldsSchema,
        ...clearableTextsSchema,
        category: templateFieldsSchema.category
          .optional()
          .describe('The category, which cannot change'),
        dueOn: localDateSchema.optional().describe('New date, today or later'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ vivariumId, plannedEntryId, dueOn, ...changes }) =>
      runTool(context, 'update_planned_entry', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'record')
        checkInhabitantId(context, changes.inhabitantId)
        const entry = await findPlannedEntry(context, vivarium, plannedEntryId)
        checkChanges(context, { ...changes, dueOn }, entry.category)
        const data = await validatePlannedEntry(
          context,
          vivarium,
          { ...mergedTemplate(entry, changes), dueOn: dueOn ?? entry.dueDate ?? undefined },
          entry
        )
        const service = await app.container.make(RoutineService)
        try {
          await service.updatePlannedEntry(vivarium, entry, data)
        } catch (error) {
          /**
           * Completed or dropped since it was read.
           */
          if (error instanceof lucidErrors.E_ROW_NOT_FOUND) {
            throw plannedEntryNotFound(context)
          }
          throw error
        }
        return assistantPlannedEntry(context, vivarium, entry.id)
      })
  )
}
