import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * An inhabitant of the vivarium was created with its first entry
 * (docs/features/17-population.md): one event for both. Emitted by InhabitantService once the transaction is committed;
 * it carries the vivarium only (ADR 0014).
 */
export default class InhabitantCreated extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
