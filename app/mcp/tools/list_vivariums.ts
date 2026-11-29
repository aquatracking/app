import { z } from 'zod'
import { DateTime } from 'luxon'
import Vivarium from '#models/vivarium'
import type { McpServer } from '@modelcontextprotocol/server'
import { runTool } from '#mcp/tool'
import { assistantInstant, type AssistantContext } from '#mcp/context'
import AssistantVivariumTransformer from '#transformers/assistant_vivarium_transformer'

/**
 * The vivariums of the user, in service then archived, with their time
 * zone and local time (docs/features/08-mcp.md).
 */
export function registerListVivariums(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_vivariums',
    {
      title: 'List tanks',
      description:
        "Lists the user's tanks (aquariums, terrariums, paludariums), in service first, then archived ones (read-only). Also returns the user's IANA time zone and current local time: dates sent to other tools are local times in this zone.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () =>
      runTool(context, 'list_vivariums', async () => {
        const vivariums = await Vivarium.query()
          .where('user_id', context.app.userId)
          .withScopes((scopes) => scopes.withLastReading())
          .orderByRaw('archived_at is not null')
          .orderBy('name', 'asc')
        return {
          timezone: context.timezone,
          now: assistantInstant(DateTime.now(), context.timezone),
          vivariums: AssistantVivariumTransformer.transform(vivariums, context.timezone),
        }
      })
  )
}
