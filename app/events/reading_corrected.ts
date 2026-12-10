import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * A reading of the vivarium was corrected
 * (docs/features/06-measures.md). Emitted by its service once the
 * transaction is committed; it carries the vivarium only (ADR 0014).
 */
export default class ReadingCorrected extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
