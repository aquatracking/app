import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * A recurring task of the vivarium was updated
 * (docs/features/15-routine.md). Emitted by its service once the
 * transaction is committed; it carries the vivarium only (ADR 0014).
 */
export default class RecurringTaskUpdated extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
