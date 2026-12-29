import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { ToolRefusal, UUID, findVivarium, runTool } from '#mcp/tool'
import { LogEntryService } from '#services/log_entry_service'
import { localDateTime, localDateTimeSchema } from '#mcp/tools/reading_input'
import {
  assistantLogEntry,
  logEntryNotFound,
  logFieldsSchema,
  reuseNames,
  validateLogEntry,
} from '#mcp/tools/log_entry_input'
import { recurringTaskNotFound } from '#mcp/tools/routine_input'

/**
 * Texts an assistant may replace, never empty: only the comment is
 * removed, with an explicit null.
 */
const TEXTS = ['productName', 'task', 'comment'] as const

/**
 * Edits an entry of the log without removing anything from it but its
 * comment, nor changing its category (docs/features/13-log.md): an argument sent
 * replaces the value, an argument not sent keeps it. Without a new date,
 * the instant is kept.
 */
export function registerUpdateLogEntry(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'update_log_entry',
    {
      title: 'Update a log entry',
      description: `Changes an existing entry of the log of a tank: the fields sent replace those of the entry, the others are kept. A new date is also that of its photos. Its category cannot be changed, no field can be emptied and nothing can be deleted; only comment is removed, with null (not for a "note"). The inhabitant of an "inhabitants" entry cannot change, nor its quantity be removed; its movement and quantity can, if the number of the inhabitant never becomes negative. dose and doseUnit always go together. recurringTaskId links the entry to a recurring task of its category, which counts it as done; a link cannot be removed. ${reuseNames}`,
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        entryId: z.string().describe('Id of the entry, from list_log_entries'),
        occurredAt: localDateTimeSchema.optional(),
        ...logFieldsSchema,
        comment: logFieldsSchema.comment
          .unwrap()
          .nullable()
          .optional()
          .describe('Free comment; null removes it, except for "note"'),
        inhabitantId: z
          .string()
          .optional()
          .describe('The inhabitant of the entry, which cannot change'),
        quantity: logFieldsSchema.quantity
          .unwrap()
          .nullable()
          .optional()
          .describe(
            'Number of individuals of the movement; it cannot be removed (no null): from 0 for a "census", 1 otherwise'
          ),
        recurringTaskId: z
          .string()
          .optional()
          .describe('Id of the recurring task this entry completes, from list_recurring_tasks'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ vivariumId, entryId, ...changes }) =>
      runTool(context, 'update_log_entry', async () => {
        const { i18n } = context
        const vivarium = await findVivarium(context, vivariumId, 'record')
        if (Object.values(changes).every((value) => value === undefined)) {
          throw new ToolRefusal(
            'E_NOTHING_TO_UPDATE',
            i18n.t('assistant.errors.log_nothing_to_update')
          )
        }
        if (changes.inhabitantId !== undefined) {
          throw new ToolRefusal('E_INHABITANT_FIXED', i18n.t('assistant.errors.inhabitant_fixed'))
        }
        if (changes.quantity === null) {
          throw new ToolRefusal(
            'E_EMPTY_TEXT',
            i18n.t('assistant.errors.log_empty_text', { field: 'quantity' })
          )
        }
        if ((changes.dose === undefined) !== (changes.doseUnit === undefined)) {
          throw new ToolRefusal('E_DOSE_WITH_UNIT', i18n.t('assistant.errors.log_dose_with_unit'))
        }
        const emptied = TEXTS.find((field) => changes[field]?.trim() === '')
        if (emptied) {
          throw new ToolRefusal(
            'E_EMPTY_TEXT',
            i18n.t(
              emptied === 'comment'
                ? 'assistant.errors.log_empty_clearable'
                : 'assistant.errors.log_empty_text',
              { field: emptied }
            )
          )
        }

        if (changes.recurringTaskId !== undefined && !UUID.test(changes.recurringTaskId)) {
          throw recurringTaskNotFound(context)
        }

        const service = await app.container.make(LogEntryService)
        const entry = UUID.test(entryId) ? await service.find(vivarium, entryId) : null
        if (!entry) {
          throw logEntryNotFound(context)
        }
        const data = await validateLogEntry(
          context,
          vivarium,
          {
            category: entry.category,
            occurredAt: changes.occurredAt ?? localDateTime(entry.occurredAt, context.timezone),
            volumeLiters: changes.volumeLiters ?? entry.volumeLiters ?? undefined,
            productName: changes.productName ?? entry.productName ?? undefined,
            dose: changes.dose ?? entry.dose ?? undefined,
            doseUnit: changes.doseUnit ?? entry.doseUnit ?? undefined,
            task: changes.task ?? entry.task ?? undefined,
            inhabitantId: entry.inhabitantId ?? undefined,
            movement: changes.movement ?? entry.movement ?? undefined,
            quantity: changes.quantity ?? entry.quantity ?? undefined,
            comment:
              changes.comment === null
                ? undefined
                : (changes.comment ?? entry.comment ?? undefined),
            recurringTaskId: changes.recurringTaskId,
          },
          entry
        )
        try {
          await service.update(vivarium, entry, data, context.timezone)
        } catch (error) {
          /**
           * Deleted since it was read.
           */
          if (error instanceof lucidErrors.E_ROW_NOT_FOUND) {
            throw logEntryNotFound(context)
          }
          throw error
        }
        return assistantLogEntry(context, service, vivarium, entry.id)
      })
  )
}
