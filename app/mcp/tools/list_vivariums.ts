import { z } from 'zod'
import Vivarium from '#models/vivarium'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import { runTool } from '#mcp/tool'
import { assistantInstant, type AssistantContext } from '#mcp/context'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { AgendaService } from '#services/agenda_service'
import { viewerOf } from '#mcp/tools/routine_input'
import AssistantVivariumTransformer from '#transformers/assistant_vivarium_transformer'

/**
 * The vivariums the user owns or is a member of, in service then
 * archived, with their time zone and local time (docs/features/08-mcp.md,
 * docs/features/11-sharing.md), and their types to measure and stale, as
 * the "To do" list of the home page, in one query for all of them
 * (docs/features/14-measure-schedule.md), and their tasks and planned
 * entries due (docs/features/15-routine.md), in two more queries.
 */
export function registerListVivariums(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_vivariums',
    {
      title: 'List tanks',
      description:
        "Lists the user's tanks (aquariums, terrariums, paludariums), their own and those shared with them by their owner, in service first, then archived ones (read-only). Each tank gives the codes of its tracked parameters that are due to be measured again (dueTypes: their measuring interval has elapsed since their last value, or they have one and were never measured) and of those whose last value is stale (staleTypes: too old to tell the state of the tank), both empty for an archived tank: this tells what the user has to test in one call. Each tank also gives its recurring tasks and planned entries due (dueTasks: kind recurring or planned, id, title, due date and days overdue, 0 for today), the most overdue first, empty for an archived tank. Also returns the user's IANA time zone and current local time: dates sent to other tools are local times in this zone.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () =>
      runTool(context, 'list_vivariums', async () => {
        const vivariums = await Vivarium.query()
          .withScopes((scopes) => scopes.accessibleBy(context.app.user))
          .preload('owner')
          .withScopes((scopes) => scopes.withLastReading())
          .orderByRaw('archived_at is not null')
          .orderBy('name', 'asc')
        const service = await app.container.make(TrackedMeasureService)
        const overviews = await service.overviews(vivariums, context.now)
        const agenda = await app.container.make(AgendaService)
        const routines = await agenda.overviews(
          vivariums.filter((vivarium) => !vivarium.isArchived),
          viewerOf(context),
          overviews
        )
        for (const vivarium of vivariums) {
          vivarium.$extras.measureOverview = overviews.get(vivarium.id)
          vivarium.$extras.routineOverview = routines.get(vivarium.id)
        }
        return {
          timezone: context.timezone,
          now: assistantInstant(context.now, context.timezone),
          vivariums: AssistantVivariumTransformer.transform(
            vivariums,
            context.timezone,
            context.app.userId
          ),
        }
      })
  )
}
