import type TrackedMeasure from '#models/tracked_measure'
import type { TargetRange } from '#models/tracked_measure'
import { BaseTransformer } from '@adonisjs/core/transformers'
import MeasureTypeTransformer from '#transformers/measure_type_transformer'

/**
 * A tracked measure, in the order of its vivarium, with its target range
 * and the one the catalog recommends for its vivarium
 * (docs/features/10-target-ranges.md). "measureType" must be preloaded.
 */
export default class TrackedMeasureTransformer extends BaseTransformer<TrackedMeasure> {
  constructor(
    resource: TrackedMeasure,
    protected recommendedFor: (code: string) => TargetRange
  ) {
    super(resource)
  }

  toObject() {
    const { measureType } = this.resource
    return {
      ...this.pick(this.resource, ['id']),
      measureType: MeasureTypeTransformer.transform(measureType).useVariant('withDecimals'),
      targetRange: this.resource.targetRange,
      recommendedTargetRange: this.recommendedFor(measureType.code),
    }
  }
}
