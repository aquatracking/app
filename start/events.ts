/*
|--------------------------------------------------------------------------
| Business events
|--------------------------------------------------------------------------
|
| The services emit a business event once a change of a vivarium is
| committed (docs/features/16-live-updates.md, ADR 0014). A listener that
| fails never fails the change, already committed: its error is logged.
|
*/

import { events } from '#generated/events'
import { listeners } from '#generated/listeners'
import logger from '@adonisjs/core/services/logger'
import emitter from '@adonisjs/core/services/emitter'

emitter.onError((event, error) => {
  logger.error(
    { err: error, event: typeof event === 'function' ? event.name : event },
    'event listener failed'
  )
})

/**
 * Each event signals its topic to the pages that follow the vivarium.
 */
const topics = {
  measures: [
    events.ReadingRecorded,
    events.ReadingCorrected,
    events.ReadingDeleted,
    events.DeviceMeasuresReceived,
    events.DeviceMeasureDeleted,
    events.DeviceMeasuresPurged,
  ],
  log: [
    events.LogEntryRecorded,
    events.LogEntryCorrected,
    events.LogEntryDeleted,
    events.InhabitantCreated,
    events.InhabitantUpdated,
    events.InhabitantDeleted,
  ],
  routine: [
    events.RecurringTaskCreated,
    events.RecurringTaskUpdated,
    events.RecurringTaskDeleted,
    events.PlannedEntryCreated,
    events.PlannedEntryUpdated,
    events.PlannedEntryDropped,
  ],
} as const

for (const [topic, topicEvents] of Object.entries(topics)) {
  for (const event of topicEvents) {
    emitter.on(event, [listeners.LiveUpdate, topic as keyof typeof topics])
  }
}
