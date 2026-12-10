import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * A reading was recorded on the vivarium (docs/features/06-measures.md).
 * Emitted by its service once the transaction is committed; it carries
 * the vivarium only (ADR 0014).
 */
export default class ReadingRecorded extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
