import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * A measure of a sensor of the vivarium was deleted
 * (docs/features/12-sensors.md). Emitted by its service once the
 * transaction is committed; it carries the vivarium only (ADR 0014).
 */
export default class DeviceMeasureDeleted extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
