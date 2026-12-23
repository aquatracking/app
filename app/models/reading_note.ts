import { compose } from '@adonisjs/core/helpers'
import { ReadingNoteSchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'

/**
 * The note of a reading (docs/CONTEXT.md, ADR 0018), found by the
 * vivarium and the instant of the reading, which has no row of its own.
 * Written by ReadingService only, with the measures.
 */
export default class ReadingNote extends compose(ReadingNoteSchema, withUuidV7) {}
