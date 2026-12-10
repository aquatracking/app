import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * A planned entry of the vivarium was dropped
 * (docs/features/15-routine.md). Emitted by its service once the
 * transaction is committed; it carries the vivarium only (ADR 0014).
 */
export default class PlannedEntryDropped extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
