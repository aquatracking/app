import type { Reading } from '#services/reading_service'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { TargetRange } from '#models/tracked_measure'
import MeasureTransformer from '#transformers/measure_transformer'

/**
 * A reading: its instant in UTC, which identifies it in the routes
 * ("2026-11-26T17:42:00Z"), its measures
 * and its note.
 */
export default class ReadingTransformer extends BaseTransformer<Reading> {
  /**
   * @param timezone Time zone of the user, for the "forEdit" variant.
   * @param targetRanges Current target ranges, for the status of each
   * value (MeasureTransformer).
   */
  constructor(
    resource: Reading,
    protected timezone = 'UTC',
    protected targetRanges: Map<string, TargetRange> = new Map()
  ) {
    super(resource)
  }

  toObject() {
    return {
      measuredAt: this.resource.measuredAt.toUTC().toISO({ suppressMilliseconds: true })!,
      measures: this.resource.measures.map((measure) =>
        new MeasureTransformer(measure, this.targetRanges).toObject()
      ),
      note: this.resource.note,
    }
  }

  /**
   * A reading being edited, with its date and time in the time zone of
   * the user as a "datetime-local" field expects them.
   */
  forEdit() {
    return {
      ...this.toObject(),
      localMeasuredAt: this.resource.measuredAt
        .setZone(this.timezone)
        .toFormat("yyyy-MM-dd'T'HH:mm"),
    }
  }
}
