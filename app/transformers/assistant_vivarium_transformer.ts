import { DateTime } from 'luxon'
import type Vivarium from '#models/vivarium'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { assistantInstant } from '#mcp/context'

/**
 * A vivarium as sent to an assistant (docs/features/08-mcp.md), with the
 * instant of its last reading when the query computed it
 * ("lastMeasuredAt"), and whether the user owns it, else the name of its
 * owner (docs/features/10-sharing.md): "owner" must be preloaded.
 */
export default class AssistantVivariumTransformer extends BaseTransformer<Vivarium> {
  constructor(
    resource: Vivarium,
    protected timezone: string,
    protected userId: string
  ) {
    super(resource)
  }

  toObject() {
    const lastMeasuredAt: Date | null | undefined = this.resource.$extras.lastMeasuredAt
    return {
      ...this.pick(this.resource, ['id', 'name', 'kind', 'waterType', 'climate']),
      startedOn: this.resource.startedOn.toISODate()!,
      archived: this.resource.isArchived,
      owned: this.resource.userId === this.userId,
      ownerName: this.resource.userId === this.userId ? null : this.resource.owner.displayName,
      ...(lastMeasuredAt !== undefined && {
        lastReadingAt: lastMeasuredAt
          ? assistantInstant(DateTime.fromJSDate(lastMeasuredAt), this.timezone)
          : null,
      }),
    }
  }
}
