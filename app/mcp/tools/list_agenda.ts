import { z } from 'zod'
import Vivarium from '#models/vivarium'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { ToolRefusal, findVivarium, runTool } from '#mcp/tool'
import { AgendaService } from '#services/agenda_service'
import { addDays, daysBetween } from '#models/recurring_task'
import { isLocalDate } from '#validators/rules/local_date'
import { localDateSchema, viewerOf } from '#mcp/tools/routine_input'
import AssistantAgendaItemTransformer from '#transformers/assistant_agenda_item_transformer'

/**
 * Days of the period by default: today and the next 13 days.
 */
const DEFAULT_DAYS = 14

/**
 * Days of the period at most, bounds included: a quarter.
 */
const MAX_DAYS = 92

/**
 * The agenda of a vivarium, or of all those in service the user sees
 * (docs/features/15-routine.md, "Assistants"): what is due when the
 * period starts today, then the days of the period from tomorrow, as the
 * "Agenda" tab. Empty on an archived vivarium.
 */
export function registerListAgenda(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_agenda',
    {
      title: 'List the agenda',
      description: `Lists what is to do on a tank, or on all the tanks in service without vivariumId, day by day: the planned entries, the recurring tasks at their next due date, their later dates (projected: true) and the parameters due to be measured. When the period starts today, it first lists what is due now (overdue or today, then parameters stale or to measure). The days listed go from tomorrow to "to". from is today by default and cannot be in the past (the past is in list_log_entries); to is from + ${DEFAULT_DAYS - 1} days by default; the period lasts ${MAX_DAYS} days at most. Each item gives the id and name of its tank.`,
      inputSchema: z.object({
        vivariumId: z
          .string()
          .optional()
          .describe('Id from list_vivariums; all tanks in service without it'),
        from: localDateSchema.optional().describe('First day, today or later; today by default'),
        to: localDateSchema.optional().describe('Last day, included'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId, from, to }) =>
      runTool(context, 'list_agenda', async () => {
        const { i18n } = context
        const viewer = viewerOf(context)
        const agenda = await app.container.make(AgendaService)
        const today = agenda.today(viewer)
        const start = from ?? today
        const end = to ?? addDays(start, DEFAULT_DAYS - 1)
        if (!isLocalDate(start) || !isLocalDate(end)) {
          throw new ToolRefusal('E_INVALID_DATE', i18n.t('assistant.errors.invalid_date'))
        }
        if (end < start) {
          throw new ToolRefusal(
            'E_INVALID_DATE_RANGE',
            i18n.t('assistant.errors.invalid_date_range')
          )
        }
        if (start < today) {
          throw new ToolRefusal('E_AGENDA_PAST', i18n.t('assistant.errors.agenda_past'))
        }
        if (daysBetween(start, end) >= MAX_DAYS) {
          throw new ToolRefusal(
            'E_AGENDA_TOO_LONG',
            i18n.t('assistant.errors.agenda_too_long', { days: MAX_DAYS })
          )
        }

        const vivariums =
          vivariumId !== undefined
            ? [await findVivarium(context, vivariumId, 'view')].filter(
                (vivarium) => !vivarium.isArchived
              )
            : await Vivarium.query()
                .withScopes((scopes) => scopes.accessibleBy(context.app.user))
                .withScopes((scopes) => scopes.active())
        const routines = await agenda.routines(vivariums, viewer, { until: end })
        /**
         * Plain objects: the serializer of the tools does not resolve a
         * collection nested in the days.
         */
        const transform = (items: ReturnType<AgendaService['due']>) =>
          items.map((item) =>
            new AssistantAgendaItemTransformer(item, context.timezone, i18n).toObject()
          )
        const first = addDays(today, 1)
        return {
          from: start,
          to: end,
          ...(start === today && { due: transform(agenda.due(routines, viewer)) }),
          days: agenda
            .days(routines, viewer, start > first ? start : first, end)
            .map(({ date, items }) => ({ date, items: transform(items) })),
        }
      })
  )
}
