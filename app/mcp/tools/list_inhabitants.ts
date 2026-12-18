import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { InhabitantService } from '#services/inhabitant_service'
import AssistantInhabitantTransformer from '#transformers/assistant_inhabitant_transformer'

/**
 * The population of a vivarium, as its page lists it, and the species
 * already entered (docs/features/17-population.md).
 */
export function registerListInhabitants(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_inhabitants',
    {
      title: 'List inhabitants',
      description:
        'Returns the population of a tank: its current inhabitants (fauna and flora, a group of one species or a single named individual), each with its number of individuals, computed from the "inhabitants" entries of the log (an estimate when it is not counted), then its planned inhabitants (planned: true), expected but not in the tank yet, without number until their planned arrival or birth is done, and, with includeFormer, its former inhabitants (number 0), the most recent departure first. Also returns the species already entered on the user\'s tanks, to reuse their name as is. The "id" of an inhabitant identifies it for create_log_entry and update_inhabitant.',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        includeFormer: z
          .boolean()
          .optional()
          .describe('Also return the former inhabitants; false by default'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId, includeFormer }) =>
      runTool(context, 'list_inhabitants', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        const service = await app.container.make(InhabitantService)
        const { current, planned, former } = service.sorted(
          await service.list([vivarium.id]),
          context.i18n.locale
        )
        return {
          inhabitants: AssistantInhabitantTransformer.transform(
            [...current, ...planned, ...(includeFormer ? former : [])],
            context.timezone,
            context.i18n
          ),
          species: await service.speciesSuggestions(context.app.user),
        }
      })
  )
}
