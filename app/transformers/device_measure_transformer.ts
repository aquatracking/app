import type Measure from '#models/measure'
import { iso } from '#helpers/instants'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { NO_TARGET_RANGE, targetStatus, type TargetRange } from '#models/tracked_measure'

/**
 * A measure of a sensor in the history, one per line
 * (docs/features/12-sensors.md): its instant, its value, its type and its
 * sensor. "measureType" and "device" must be preloaded.
 */
export default class DeviceMeasureTransformer extends BaseTransformer<Measure> {
  /**
   * @param targetRanges Current target range of each tracked type, by
   * measure type id, for the status of the value.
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
      id: this.resource.id,
      measuredAt: iso(this.resource.measuredAt),
      value: this.resource.value,
      measureType: this.pick(this.resource.measureType, ['code', 'unit', 'decimals']),
      deviceName: this.resource.device.name,
      status: targetStatus(range, this.resource.value),
    }
  }
}
