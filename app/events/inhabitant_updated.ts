import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * The card of an inhabitant of the vivarium was edited
 * (docs/features/17-population.md). Emitted by InhabitantService once the transaction is committed;
 * it carries the vivarium only (ADR 0014).
 */
export default class InhabitantUpdated extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
