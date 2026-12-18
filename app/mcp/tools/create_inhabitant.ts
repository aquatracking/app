import { z } from 'zod'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { ToolRefusal, findVivarium, runTool } from '#mcp/tool'
import { INHABITANT_KINDS } from '#models/inhabitant'
import { InhabitantService } from '#services/inhabitant_service'
import { LogEntryService } from '#services/log_entry_service'
import { assistantLogEntry } from '#mcp/tools/log_entry_input'
import { PLANNED_MOVEMENTS } from '#catalog/log_categories'
import {
  FIRST_MOVEMENTS,
  createInhabitantValidator,
  planInhabitantValidator,
} from '#validators/inhabitant'
import { localDateTime, localDateTimeSchema } from '#mcp/tools/reading_input'
import { assistantPlannedEntry, localDateSchema } from '#mcp/tools/routine_input'
import AssistantInhabitantTransformer from '#transformers/assistant_inhabitant_transformer'

/**
 * A new inhabitant with its first entry, with the rules of the "New
 * inhabitant" window and the user of the connected app as the author of
 * the entry (docs/features/17-population.md); or, with "planned", with
 * its arrival or birth planned (docs/features/18-planned-inhabitants.md).
 */
export function registerCreateInhabitant(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'create_inhabitant',
    {
      title: 'Create an inhabitant',
      description:
        'Adds an inhabitant to the population of a tank, with its first log entry: a group of individuals of one species (12 neon tetras, a clump of Java moss) or a single one with a name (a bearded dragon called Rex). Call list_inhabitants first: an arrival of more individuals in a group already there is a log entry of that inhabitant (create_log_entry, category "inhabitants"), not a new inhabitant; and reuse as is the name of a species already entered. Two inhabitants of a tank cannot have the same displayed name (its name, or its species without name): give a name to tell two groups of one species apart. counted is false for an inhabitant whose number is only an estimate (a shrimp colony, plants). The first entry is an "arrival" by default, a "birth" (fauna only) or a "census" of individuals already there; its quantity is required. Without occurredAt, it is dated now. For an inhabitant expected but not in the tank yet (fish ordered, fry expected), send planned: true: no log entry is created, but a planned entry of its "arrival" (by default) or "birth", with an optional quantity, dueOn and instructions, and the comment; it does not count in the population until that planned entry is done with create_log_entry and its plannedEntryId.',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        species: z.string().describe('Common name of the species, as the user says it'),
        scientificName: z.string().optional().describe('Scientific name, optional'),
        name: z
          .string()
          .optional()
          .describe('Name of a single individual or of a group, optional ("Rex")'),
        kind: z.string().describe(`One of: ${INHABITANT_KINDS.join(', ')}`),
        counted: z
          .boolean()
          .optional()
          .describe('Whether each individual is counted; true by default'),
        movement: z
          .string()
          .optional()
          .describe(
            `First entry, one of: ${FIRST_MOVEMENTS.join(', ')}; with planned, one of: ${PLANNED_MOVEMENTS.join(', ')}; "arrival" by default`
          ),
        quantity: z
          .number()
          .optional()
          .describe('Number of individuals, from 1: required, optional with planned'),
        occurredAt: localDateTimeSchema.optional().describe('Without planned only'),
        comment: z.string().optional().describe('Comment of the first entry or of the planned one'),
        planned: z
          .boolean()
          .optional()
          .describe('True for an inhabitant expected, not in the tank yet; false by default'),
        dueOn: localDateSchema
          .optional()
          .describe(
            'With planned only: expected date "YYYY-MM-DD" in the user\'s time zone, today or later'
          ),
        instructions: z
          .string()
          .optional()
          .describe('With planned only: instructions shown with the planned entry'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ vivariumId, occurredAt, planned, dueOn, instructions, ...fields }) =>
      runTool(context, 'create_inhabitant', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'record')
        const filled = (value?: string) => (value?.trim() === '' ? undefined : value)
        const service = await app.container.make(InhabitantService)
        const meta = { timezone: context.timezone, startedOn: vivarium.startedOn.toISODate()! }
        if (planned) {
          if (occurredAt !== undefined) {
            throw new ToolRefusal(
              'E_PLANNED_OCCURRED_AT',
              context.i18n.t('assistant.errors.planned_occurred_at')
            )
          }
          const data = await planInhabitantValidator.validate(
            {
              ...fields,
              scientificName: filled(fields.scientificName),
              name: filled(fields.name),
              movement: filled(fields.movement),
              comment: filled(fields.comment),
              dueOn: filled(dueOn),
              instructions: filled(instructions),
            },
            { meta, messagesProvider: context.i18n.createMessagesProvider() }
          )
          const created = await service.plan(vivarium, data)
          const inhabitant = await service.find(vivarium, created.inhabitant.id)
          return {
            inhabitant: new AssistantInhabitantTransformer(
              inhabitant!,
              context.timezone,
              context.i18n
            ).toObject(),
            plannedEntry: await assistantPlannedEntry(context, vivarium, created.planned.id),
          }
        }
        if (dueOn !== undefined || instructions !== undefined) {
          throw new ToolRefusal(
            'E_NOT_PLANNED_FIELDS',
            context.i18n.t('assistant.errors.not_planned_fields')
          )
        }
        const data = await createInhabitantValidator.validate(
          {
            ...fields,
            scientificName: filled(fields.scientificName),
            name: filled(fields.name),
            movement: filled(fields.movement),
            comment: filled(fields.comment),
            occurredAt: occurredAt ?? localDateTime(DateTime.now(), context.timezone),
          },
          { meta, messagesProvider: context.i18n.createMessagesProvider() }
        )
        const { inhabitant, entry } = await service.create(vivarium, context.app.user, data)
        const created = await service.find(vivarium, inhabitant.id)
        return {
          inhabitant: new AssistantInhabitantTransformer(
            created!,
            context.timezone,
            context.i18n
          ).toObject(),
          entry: await assistantLogEntry(
            context,
            await app.container.make(LogEntryService),
            vivarium,
            entry.id
          ),
        }
      })
  )
}
