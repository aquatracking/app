import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * An entry of the log of the vivarium was corrected
 * (docs/features/13-log.md). Emitted by its service once the transaction
 * is committed; it carries the vivarium only (ADR 0014).
 */
export default class LogEntryCorrected extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
