import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * An inhabitant of the vivarium was deleted
 * (docs/features/17-population.md). Emitted by InhabitantService once the transaction is committed;
 * it carries the vivarium only (ADR 0014).
 */
export default class InhabitantDeleted extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
