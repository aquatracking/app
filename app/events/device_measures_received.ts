import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * A send of a sensor recorded at least one measure on the vivarium
 * (docs/features/12-sensors.md). Emitted by its service once the
 * transaction is committed; it carries the vivarium only (ADR 0014).
 */
export default class DeviceMeasuresReceived extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
