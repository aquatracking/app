import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { McpServer } from '@modelcontextprotocol/server'
import TrackedMeasure, { TARGET_BOUNDS } from '#models/tracked_measure'
import { MeasureTypeCatalog } from '#catalog/measure_types'
import type { AssistantContext } from '#mcp/context'
import { ToolRefusal, findVivarium, runTool } from '#mcp/tool'
import { targetRangeValidator } from '#validators/tracked_measure'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import AssistantTargetRangeTransformer from '#transformers/assistant_target_range_transformer'

const boundSchema = (description: string) =>
  z.number().nullable().optional().describe(`${description}; null removes it, omitted keeps it`)

/**
 * Sets bounds of the target range and alert limits of a tracked measure
 * (docs/features/10-target-ranges.md): a bound sent replaces it, null
 * removes it, a bound not sent is kept. The resulting bounds follow the
 * rules of the form. Removing a bound deletes no data.
 */
export function registerSetTargetRange(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'set_target_range',
    {
      title: 'Set a target range',
      description:
        'Sets the target range (the zone aimed at) and the alert limits (beyond them, a problem) of a tracked parameter of a tank. Send only the bounds to change: a number replaces the bound, null removes it, an omitted bound is kept. Bounds must be in order: alertMin ≤ targetMin ≤ targetMax ≤ alertMax, within the bounds of plausibility and decimals of the parameter.',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        type: z.string().describe('Code of a tracked parameter, e.g. "no3"'),
        alertMin: boundSchema('Lower alert limit'),
        targetMin: boundSchema('Lower bound of the target range'),
        targetMax: boundSchema('Upper bound of the target range'),
        alertMax: boundSchema('Upper alert limit'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ vivariumId, type, ...bounds }) =>
      runTool(context, 'set_target_range', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'update')
        if (TARGET_BOUNDS.every((bound) => bounds[bound] === undefined)) {
          throw new ToolRefusal('E_NO_BOUND', context.i18n.t('assistant.errors.no_bound'))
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

        const merged = { ...trackedMeasure.targetRange, ...bounds }
        const catalog = await app.container.make(MeasureTypeCatalog)
        const range = await targetRangeValidator.validate(
          Object.fromEntries(
            TARGET_BOUNDS.map((bound) => [
              bound,
              merged[bound] === null ? null : String(merged[bound]),
            ])
          ),
          {
            meta: { measureType: catalog.find(type)! },
            messagesProvider: context.i18n.createMessagesProvider(),
          }
        )
        const service = await app.container.make(TrackedMeasureService)
        try {
          await service.setTargetRange(vivarium, trackedMeasure, range)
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
          last?.value ?? null,
          context.i18n
        )
      })
  )
}
