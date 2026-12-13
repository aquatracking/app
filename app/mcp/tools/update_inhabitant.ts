import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { ToolRefusal, findVivarium, runTool } from '#mcp/tool'
import { InhabitantService } from '#services/inhabitant_service'
import { updateInhabitantValidator } from '#validators/inhabitant'
import { findInhabitant, inhabitantNotFound } from '#mcp/tools/inhabitant_input'
import AssistantInhabitantTransformer from '#transformers/assistant_inhabitant_transformer'

/**
 * Texts of the card an assistant may replace, never with an empty one:
 * the scientific name and the name are removed with an explicit null.
 */
const TEXTS = ['species', 'scientificName', 'name'] as const

/**
 * Edits the card of an inhabitant (docs/features/17-population.md): an
 * argument sent replaces the value, an argument not sent keeps it. Fauna
 * or flora does not change: "kind" is refused, not ignored.
 */
export function registerUpdateInhabitant(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'update_inhabitant',
    {
      title: 'Update an inhabitant',
      description:
        'Changes the card of an inhabitant of a tank: its species, scientific name, name, and whether it is counted. The fields sent replace those of the inhabitant, the others are kept; scientificName and name are removed with null, no text can be emptied. kind (fauna or flora) cannot change. Its number changes only through its log entries (create_log_entry, category "inhabitants"). Counting it again is refused while one of its entries is a birth or a death without quantity.',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        inhabitantId: z.string().describe('Id of the inhabitant, from list_inhabitants'),
        species: z.string().optional().describe('Common name of the species'),
        scientificName: z
          .string()
          .nullable()
          .optional()
          .describe('Scientific name; null removes it'),
        name: z.string().nullable().optional().describe('Name; null removes it'),
        counted: z.boolean().optional().describe('Whether each individual is counted'),
        kind: z.string().optional().describe('Fauna or flora, which cannot change'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ vivariumId, inhabitantId, kind, ...changes }) =>
      runTool(context, 'update_inhabitant', async () => {
        const { i18n } = context
        const vivarium = await findVivarium(context, vivariumId, 'record')
        const inhabitant = await findInhabitant(context, vivarium, inhabitantId)
        if (kind === undefined && Object.values(changes).every((value) => value === undefined)) {
          throw new ToolRefusal(
            'E_NOTHING_TO_UPDATE',
            i18n.t('assistant.errors.log_nothing_to_update')
          )
        }
        const emptied = TEXTS.find((field) => changes[field]?.trim() === '')
        if (emptied) {
          throw new ToolRefusal(
            'E_EMPTY_TEXT',
            i18n.t(
              emptied === 'species'
                ? 'assistant.errors.log_empty_text'
                : 'assistant.errors.log_empty_clearable',
              { field: emptied }
            )
          )
        }
        const kept = (field: 'scientificName' | 'name') =>
          changes[field] === null ? undefined : (changes[field] ?? inhabitant[field] ?? undefined)
        const data = await updateInhabitantValidator.validate(
          {
            species: changes.species ?? inhabitant.species,
            scientificName: kept('scientificName'),
            name: kept('name'),
            counted: changes.counted ?? inhabitant.counted,
            kind,
          },
          { messagesProvider: i18n.createMessagesProvider() }
        )
        const service = await app.container.make(InhabitantService)
        try {
          await service.update(vivarium, inhabitant, data)
        } catch (error) {
          /**
           * Deleted since it was read.
           */
          if (error instanceof lucidErrors.E_ROW_NOT_FOUND) {
            throw inhabitantNotFound(context)
          }
          throw error
        }
        const updated = await findInhabitant(context, vivarium, inhabitant.id)
        return new AssistantInhabitantTransformer(updated, context.timezone, i18n).toObject()
      })
  )
}
