import type Vivarium from '#models/vivarium'
import { BaseEvent } from '@adonisjs/core/events'

/**
 * An entry of the log of the vivarium was recorded, possibly completing
 * a recurring task or a planned entry (docs/features/13-log.md). Emitted
 * by its service once the transaction is committed; it carries the
 * vivarium only (ADR 0014).
 */
export default class LogEntryRecorded extends BaseEvent {
  constructor(public vivarium: Vivarium) {
    super()
  }
}
