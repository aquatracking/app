import { z } from 'zod'
import type LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import { ToolRefusal } from '#mcp/tool'
import type { AssistantContext } from '#mcp/context'
import { logEntryValidator } from '#validators/log_entry'
import { LOG_CATEGORIES, DOSE_UNITS, MOVEMENTS } from '#catalog/log_categories'
import type { LogEntryService } from '#services/log_entry_service'
import AssistantLogEntryTransformer from '#transformers/assistant_log_entry_transformer'

/**
 * Fields of an entry of the log sent by an assistant, all optional:
 * which ones apply depends on the category. The unit is a string, checked
 * by the application: an unknown one is refused in the language of the
 * user (docs/features/13-log.md).
 */
export const logFieldsSchema = {
  volumeLiters: z
    .number()
    .optional()
    .describe('Volume in liters, for "water_change" (required) and "top_off" (optional)'),
  productName: z.string().optional().describe('Name of the product, required for "product"'),
  dose: z.number().optional().describe('Dose of the product, always with doseUnit'),
  doseUnit: z
    .string()
    .optional()
    .describe(`Unit of the dose, one of: ${DOSE_UNITS.join(', ')}. Always with dose`),
  task: z.string().optional().describe('What was done, in a few words, required for "maintenance"'),
  inhabitantId: z
    .string()
    .optional()
    .describe('Id of the inhabitant, from list_inhabitants, required for "inhabitants"'),
  movement: z
    .string()
    .optional()
    .describe(
      `What happened to the inhabitant, required for "inhabitants", one of: ${MOVEMENTS.join(', ')}. "birth" is for fauna only; "census" replaces its number`
    ),
  quantity: z
    .number()
    .optional()
    .describe(
      'Number of individuals of the movement, a whole number: required for "arrival" and "census" (0 allowed for a census), and for "birth" and "death" of a counted inhabitant; a "removal" without quantity removes the whole group'
    ),
  comment: z.string().optional().describe('Free comment, required for "note"'),
}

export const categoryDescription = `Category, one of: ${LOG_CATEGORIES.join(', ')}. "water_change" and "top_off" do not apply to a terrarium; "inhabitants" records a movement of an inhabitant of the population`

export const reuseNames =
  'Before adding a product or a maintenance, call list_log_suggestions and reuse an existing product or task name as is when it means the same thing, rather than writing a variant of it.'

export interface LogEntryInput {
  category: string
  occurredAt: string
  volumeLiters?: number
  productName?: string
  dose?: number
  doseUnit?: string
  task?: string
  inhabitantId?: string
  movement?: string
  quantity?: number
  comment?: string
  recurringTaskId?: string
  plannedEntryId?: string
}

/**
 * Validates an entry of an assistant with the validator of the entry
 * form (docs/features/13-log.md): the same rules and messages, in the
 * language of the user. Numbers are sent to it as the text of the form
 * fields, and an empty text as an absent field, as the form does.
 */
export function validateLogEntry(
  context: AssistantContext,
  vivarium: Vivarium,
  input: LogEntryInput,
  entry?: LogEntry
) {
  const text = (value?: number) => (value === undefined ? undefined : String(value))
  const filled = (value?: string) => (value?.trim() === '' ? undefined : value)
  return logEntryValidator.validate(
    {
      ...input,
      volumeLiters: text(input.volumeLiters),
      dose: text(input.dose),
      productName: filled(input.productName),
      doseUnit: filled(input.doseUnit),
      task: filled(input.task),
      inhabitantId: filled(input.inhabitantId),
      movement: filled(input.movement),
      comment: filled(input.comment),
    },
    {
      meta: {
        timezone: context.timezone,
        kind: vivarium.kind,
        startedOn: vivarium.startedOn.toISODate()!,
        editedOccurredAt: entry?.occurredAt ?? null,
        editedEntry: entry && { category: entry.category, inhabitantId: entry.inhabitantId },
      },
      messagesProvider: context.i18n.createMessagesProvider(),
    }
  )
}

/**
 * The refusal of an entry that does not exist on the vivarium.
 */
export function logEntryNotFound(context: AssistantContext) {
  return new ToolRefusal(
    'E_LOG_ENTRY_NOT_FOUND',
    context.i18n.t('assistant.errors.log_entry_not_found')
  )
}

/**
 * The entry as sent back after a change, read again with its author, its
 * inhabitant and the number after it, and its photos.
 */
export async function assistantLogEntry(
  context: AssistantContext,
  service: LogEntryService,
  vivarium: Vivarium,
  id: string
) {
  const entry = await service.find(vivarium, id)
  if (!entry) {
    throw logEntryNotFound(context)
  }
  await service.withInhabitant(entry)
  await entry.load('photos')
  return AssistantLogEntryTransformer.transform(entry, vivarium, context.timezone, context.i18n)
}
