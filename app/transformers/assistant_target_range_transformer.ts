import type { I18n } from '@adonisjs/i18n'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type TrackedMeasure from '#models/tracked_measure'
import { targetStatus } from '#models/tracked_measure'

/**
 * The target range of a tracked measure as sent to an assistant
 * (docs/features/10-target-ranges.md): its four bounds, null when
 * missing, and the status of its last value. "measureType" must be
 * preloaded.
 */
export default class AssistantTargetRangeTransformer extends BaseTransformer<TrackedMeasure> {
  constructor(
    resource: TrackedMeasure,
    protected lastValue: number | null,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    const { measureType, targetRange } = this.resource
    return {
      code: measureType.code,
      label: this.i18n.t(`measure_types.${measureType.code}.label`),
      unit: measureType.unit,
      ...targetRange,
      status: targetStatus(targetRange, this.lastValue),
    }
  }
}
