import type Measure from '#models/measure'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { NO_TARGET_RANGE, targetStatus, type TargetRange } from '#models/tracked_measure'

/**
 * A measure of a reading, its value as a number: shown without forced
 * trailing zeros. "measureType" must be preloaded. Its type is picked
 * here rather than by MeasureTypeTransformer: a reading is nested in a day
 * at a depth that transformers do not resolve by default.
 */
export default class MeasureTransformer extends BaseTransformer<Measure> {
  /**
   * @param targetRanges Current target range of each tracked type, by
   * measure type id: the status of the value against it
   * (docs/features/10-target-ranges.md). Null for an untracked type.
   */
  constructor(
    resource: Measure,
    protected targetRanges: Map<string, TargetRange> = new Map()
  ) {
    super(resource)
  }

  toObject() {
    const range = this.targetRanges.get(this.resource.measureTypeId) ?? NO_TARGET_RANGE
    return {
      ...this.pick(this.resource, ['id', 'value']),
      measureType: this.pick(this.resource.measureType, ['code', 'unit', 'decimals']),
      status: targetStatus(range, this.resource.value),
    }
  }
}
