import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { McpServer } from '@modelcontextprotocol/server'
import TrackedMeasure, { SCHEDULE_DURATIONS, TARGET_BOUNDS } from '#models/tracked_measure'
import { MeasureTypeCatalog } from '#catalog/measure_types'
import type { AssistantContext } from '#mcp/context'
import { ToolRefusal, findVivarium, runTool } from '#mcp/tool'
import { rangesAndScheduleValidator } from '#validators/tracked_measure'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import AssistantTargetRangeTransformer from '#transformers/assistant_target_range_transformer'

const boundSchema = (description: string) =>
  z.number().nullable().optional().describe(`${description}; null removes it, omitted keeps it`)

/**
 * A duration is declared as a number: the validator refuses one that is
 * not a whole number of days within the limits, in the language of the
 * user, where the SDK would answer in its own words.
 */
const durationSchema = (description: string) =>
  z
    .number()
    .nullable()
    .optional()
    .describe(`${description}, in whole days from 1 to 365; null removes it, omitted keeps it`)

const FIELDS = [...TARGET_BOUNDS, ...SCHEDULE_DURATIONS]

/**
 * Sets bounds of the target range and alert limits of a tracked measure
 * (docs/features/10-target-ranges.md) and the durations of its schedule
 * (docs/features/14-measure-schedule.md): a field sent replaces the
 * value, null removes it, a field not sent keeps it. The resulting
 * values follow the rules of the form. Removing a bound or a duration
 * deletes no data. The tool keeps its name: renaming it would cut the
 * assistants already connected.
 */
export function registerSetTargetRange(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'set_target_range',
    {
      title: 'Set a target range and a schedule',
      description:
        'Sets the target range (the zone aimed at) and the alert limits (beyond them, a problem) of a tracked parameter of a tank. Also sets its schedule: measureEveryDays (how often it is to be measured again) and staleAfterDays (after how long its last value is too old to tell the state of the tank). Send only the fields to change, at least one: a number replaces the value, null removes it, an omitted field is kept. Bounds must be in order: alertMin ≤ targetMin ≤ targetMax ≤ alertMax, within the bounds of plausibility and decimals of the parameter. Durations are whole numbers of days from 1 to 365, with measureEveryDays ≤ staleAfterDays. Returns the parameter with its bounds, the status of its last value, its durations, its due date (dueAt) and its level (dueStatus: due, stale or null).',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        type: z.string().describe('Code of a tracked parameter, e.g. "no3"'),
        alertMin: boundSchema('Lower alert limit'),
        targetMin: boundSchema('Lower bound of the target range'),
        targetMax: boundSchema('Upper bound of the target range'),
        alertMax: boundSchema('Upper alert limit'),
        measureEveryDays: durationSchema('How often the parameter is to be measured again'),
        staleAfterDays: durationSchema('After how long its last value is stale'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ vivariumId, type, ...changes }) =>
      runTool(context, 'set_target_range', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'update')
        if (FIELDS.every((field) => changes[field] === undefined)) {
          throw new ToolRefusal(
            'E_NO_BOUND_OR_DURATION',
            context.i18n.t('assistant.errors.no_bound_or_duration')
          )
        }
        const trackedMeasure = await TrackedMeasure.query()
          .where('vivarium_id', vivarium.id)
          .whereHas('measureType', (query) => query.where('code', type))
          .preload('measureType')
          .first()
        if (!trackedMeasure) {
          throw new ToolRefusal(
            'E_MEASURE_TYPE_NOT_TRACKED',
            context.i18n.t('assistant.errors.measure_type_not_tracked')
          )
        }

        /**
         * The rules apply to the values that result from the change: a
         * duration sent alone is compared with the one saved, read under
         * the lock of the service.
         */
        const catalog = await app.container.make(MeasureTypeCatalog)
        const resolve = (saved: TrackedMeasure) => {
          const merged = { ...saved.targetRange, ...saved.schedule, ...changes }
          return rangesAndScheduleValidator.validate(
            Object.fromEntries(
              FIELDS.map((field) => [field, merged[field] === null ? null : String(merged[field])])
            ),
            {
              meta: { measureType: catalog.find(type)! },
              messagesProvider: context.i18n.createMessagesProvider(),
            }
          )
        }
        const service = await app.container.make(TrackedMeasureService)
        try {
          await service.setRangesAndSchedule(vivarium, trackedMeasure, resolve)
        } catch (error) {
          /**
           * Removed meanwhile: no longer tracked.
           */
          if (error instanceof lucidErrors.E_ROW_NOT_FOUND) {
            throw new ToolRefusal(
              'E_MEASURE_TYPE_NOT_TRACKED',
              context.i18n.t('assistant.errors.measure_type_not_tracked')
            )
          }
          throw error
        }

        const last = await vivarium
          .related('measures')
          .query()
          .where('measure_type_id', trackedMeasure.measureTypeId)
          .orderBy('measured_at', 'desc')
          .first()
        return AssistantTargetRangeTransformer.transform(
          trackedMeasure,
          last,
          context.now,
          context.timezone,
          context.i18n
        )
      })
  )
}
