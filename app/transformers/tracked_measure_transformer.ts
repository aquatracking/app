import type TrackedMeasure from '#models/tracked_measure'
import type { WaterType } from '#models/vivarium'
import type { MeasureTypeCatalog } from '#catalog/measure_types'
import { BaseTransformer } from '@adonisjs/core/transformers'
import MeasureTypeTransformer from '#transformers/measure_type_transformer'

/**
 * A tracked measure, in the order of its vivarium, with its target range
 * and the one the catalog recommends for the water type of its vivarium
 * (docs/features/10-target-ranges.md), its schedule and the default one
 * of its type, without any duration when it has none
 * (docs/features/14-measure-schedule.md). "measureType" must be
 * preloaded.
 */
export default class TrackedMeasureTransformer extends BaseTransformer<TrackedMeasure> {
  constructor(
    resource: TrackedMeasure,
    protected catalog: MeasureTypeCatalog,
    protected waterType: WaterType | null
  ) {
    super(resource)
  }

  toObject() {
    const { measureType } = this.resource
    return {
      ...this.pick(this.resource, ['id']),
      measureType: MeasureTypeTransformer.transform(measureType).useVariant('withDecimals'),
      targetRange: this.resource.targetRange,
      recommendedTargetRange: this.catalog.recommendedFor(measureType.code, this.waterType),
      schedule: this.resource.schedule,
      defaultSchedule: this.catalog.scheduleFor(measureType.code),
    }
  }
}
