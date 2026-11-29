import { DateTime } from 'luxon'
import type Vivarium from '#models/vivarium'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { assistantInstant } from '#mcp/context'

/**
 * A vivarium as sent to an assistant (docs/features/08-mcp.md), with the
 * instant of its last reading when the query computed it
 * ("lastMeasuredAt").
 */
export default class AssistantVivariumTransformer extends BaseTransformer<Vivarium> {
  constructor(
    resource: Vivarium,
    protected timezone: string
  ) {
    super(resource)
  }

  toObject() {
    const lastMeasuredAt: Date | null | undefined = this.resource.$extras.lastMeasuredAt
    return {
      ...this.pick(this.resource, ['id', 'name', 'kind', 'waterType', 'climate']),
      startedOn: this.resource.startedOn.toISODate()!,
      archived: this.resource.isArchived,
      ...(lastMeasuredAt !== undefined && {
        lastReadingAt: lastMeasuredAt
          ? assistantInstant(DateTime.fromJSDate(lastMeasuredAt), this.timezone)
          : null,
      }),
    }
  }
}
