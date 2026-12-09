import { DateTime } from 'luxon'
import type Vivarium from '#models/vivarium'
import type { MeasureOverview } from '#services/tracked_measure_service'
import type { RoutineOverview } from '#services/agenda_service'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { assistantInstant } from '#mcp/context'

/**
 * A vivarium as sent to an assistant (docs/features/08-mcp.md), with the
 * instant of its last reading when the query computed it
 * ("lastMeasuredAt"), and whether the user owns it, else the name of its
 * owner (docs/features/11-sharing.md): "owner" must be preloaded. In a
 * list, also the codes of its types to measure and of its stale types,
 * when the tool computed its overview ("measureOverview",
 * docs/features/14-measure-schedule.md), and its tasks and planned
 * entries due ("routineOverview", docs/features/15-routine.md), none on
 * an archived one.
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
    const overview: MeasureOverview | undefined = this.resource.$extras.measureOverview
    const routine: RoutineOverview | undefined = this.resource.$extras.routineOverview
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
      ...(overview && {
        dueTypes: overview.dueTypes,
        staleTypes: overview.staleTypes,
        dueTasks: (routine?.dueTasks ?? []).map(({ kind, id, title, dueOn, mark }) => ({
          kind,
          id,
          title,
          dueOn,
          overdueDays: mark.status === 'overdue' ? mark.days : 0,
        })),
      }),
    }
  }
}
