import type { I18n } from '@adonisjs/i18n'
import type { Reading } from '#services/reading_service'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { assistantInstant, assistantValue } from '#mcp/context'

/**
 * A reading as sent to an assistant (docs/features/08-mcp.md): its
 * instant, in UTC to identify it, its values and its note.
 */
export default class AssistantReadingTransformer extends BaseTransformer<Reading> {
  constructor(
    resource: Reading,
    protected timezone: string,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    return {
      measuredAt: assistantInstant(this.resource.measuredAt, this.timezone),
      values: this.resource.measures.map((measure) =>
        assistantValue(measure.measureType, measure.value, this.i18n)
      ),
      note: this.resource.note,
    }
  }
}
