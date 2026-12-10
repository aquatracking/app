import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * The measures of a sensor of the vivarium over a period were deleted,
 * at least one (docs/features/12-sensors.md). Emitted by its service
 * once the transaction is committed; it carries the vivarium only (ADR
 * 0014).
 */
export default class DeviceMeasuresPurged extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
