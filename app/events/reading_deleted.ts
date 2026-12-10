import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * A reading of the vivarium was deleted (docs/features/06-measures.md).
 * Emitted by its service once the transaction is committed; it carries
 * the vivarium only (ADR 0014).
 */
export default class ReadingDeleted extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
