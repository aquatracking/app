import type { DateTime } from 'luxon'
import type { I18n } from '@adonisjs/i18n'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type Measure from '#models/measure'
import type TrackedMeasure from '#models/tracked_measure'
import { dueOf, targetStatus } from '#models/tracked_measure'
import { assistantInstant } from '#mcp/context'

/**
 * A tracked measure as "set_target_range" answers it
 * (docs/features/10-target-ranges.md, docs/features/14-measure-schedule.md):
 * its four bounds, null when missing, the status of its last value, its
 * two durations, its due date and its level at the instant of the call.
 * "measureType" must be preloaded. Only for a vivarium in service: the
 * tool refuses an archived one.
 */
export default class AssistantTargetRangeTransformer extends BaseTransformer<TrackedMeasure> {
  constructor(
    resource: TrackedMeasure,
    protected last: Measure | null,
    protected now: DateTime,
    protected timezone: string,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    const { measureType, targetRange, schedule } = this.resource
    const { dueAt, dueStatus } = dueOf(schedule, this.last?.measuredAt ?? null, this.now)
    return {
      code: measureType.code,
      label: this.i18n.t(`measure_types.${measureType.code}.label`),
      unit: measureType.unit,
      ...targetRange,
      status: targetStatus(targetRange, this.last?.value ?? null),
      ...schedule,
      dueAt: dueAt && assistantInstant(dueAt, this.timezone),
      dueStatus,
    }
  }
}
