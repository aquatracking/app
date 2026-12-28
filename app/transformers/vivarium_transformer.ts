import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { MeasureOverview } from '#services/tracked_measure_service'
import type { RoutineOverview } from '#services/agenda_service'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { urlFor } from '@adonisjs/core/services/url_builder'

export default class VivariumTransformer extends BaseTransformer<Vivarium> {
  /**
   * The signed-in user, for the variants that tell them whether they own
   * the vivarium (docs/features/11-sharing.md).
   */
  constructor(
    resource: Vivarium,
    protected viewer: User
  ) {
    super(resource)
  }

  /**
   * A vivarium as shown on its cards, its dashboard and its form,
   * with its cover, which must be preloaded: its id, the address of its
   * image, served by a route protected by VivariumPolicy, and its framing,
   * all null without any (docs/features/22-gallery.md).
   */
  toObject() {
    const { id, cover } = this.resource
    return {
      ...this.pick(this.resource, [
        'id',
        'kind',
        'name',
        'description',
        'waterType',
        'climate',
        'lengthCm',
        'widthCm',
        'heightCm',
        'volumeLiters',
        'isArchived',
        'tankShape',
      ]),
      startedOn: this.resource.startedOn.toISODate()!,
      coverId: cover?.id ?? null,
      imageUrl: cover ? urlFor('photo_files.show', { id, photoId: cover.id }) : null,
      framing: cover?.framing ?? null,
    }
  }

  /**
   * A vivarium on the cards of the home page and of the archived ones,
   * with its sharing, the instant of the most recent measure of its active
   * sensors ("lastDeviceMeasuredAt") and that of its last reading
   * ("lastMeasuredAt"), null without any: the query computes them (scopes
   * "withLastDeviceMeasure" and "withLastReading"). On the home page, the
   * number of its tracked measures out of limits and to watch
   * ("statusCounts", docs/features/10-target-ranges.md), and whether all
   * is on target ("allOnTarget", docs/features/19-interface-redesign.md),
   * from its overview (TrackedMeasureService.overviews); null and false on
   * the archived ones.
   */
  forCard() {
    const { lastMeasuredAt, lastDeviceMeasuredAt } = this.resource.$extras as {
      lastMeasuredAt: Date | null
      lastDeviceMeasuredAt: Date | null
    }
    return {
      ...this.forDashboard(),
      lastMeasuredAt: lastMeasuredAt ? lastMeasuredAt.toISOString() : null,
      lastDeviceMeasuredAt: lastDeviceMeasuredAt ? lastDeviceMeasuredAt.toISOString() : null,
      statusCounts: this.overview?.statusCounts ?? null,
      allOnTarget: this.overview?.allOnTarget ?? false,
    }
  }

  /**
   * A vivarium on its line of the "To do" list of the home page
   * (docs/features/19-interface-redesign.md, "Accueil"): what its picture
   * needs, and the number of its tasks and planned entries overdue, with
   * the days of the most overdue one (null without any), and due today,
   * then of its stale parameters and of those to measure.
   */
  forTodo() {
    const { id, kind, waterType, name, imageUrl, tankShape, framing } = this.toObject()
    const { staleTypes, dueTypes } = this.overview!
    const { dueTasks } = this.routine!
    const overdueDays = dueTasks.flatMap(({ mark }) =>
      mark.status === 'overdue' ? [mark.days] : []
    )
    return {
      id,
      kind,
      waterType,
      name,
      imageUrl,
      tankShape,
      framing,
      overdueCount: overdueDays.length,
      overdueDays: overdueDays.length > 0 ? Math.max(...overdueDays) : null,
      todayCount: dueTasks.length - overdueDays.length,
      staleCount: staleTypes.length,
      dueCount: dueTypes.length,
    }
  }

  /**
   * A vivarium as its header shows it, with its sharing: whether the
   * viewer owns it, else the name of its owner, and its number of
   * members. The query loads them (scope "withSharing").
   */
  forDashboard() {
    const forViewer = this.forViewer()
    return {
      ...forViewer,
      ownerName: forViewer.isOwner ? null : this.resource.owner.displayName,
      membersCount: Number(this.resource.$extras.membersCount),
    }
  }

  /**
   * A vivarium in the selector of the navigation, shown on every page of
   * a signed-in user (docs/ui.md): what its line shows, and whether the
   * viewer owns it, as a vivarium shared with them is marked.
   */
  forNavigation() {
    const {
      id,
      kind,
      name,
      imageUrl,
      tankShape,
      framing,
      waterType,
      climate,
      volumeLiters,
      isOwner,
    } = this.forViewer()
    return {
      id,
      kind,
      name,
      imageUrl,
      tankShape,
      framing,
      waterType,
      climate,
      volumeLiters,
      isOwner,
    }
  }

  /**
   * The overview of its tracked measures, when the controller computed
   * it ("$extras.measureOverview").
   */
  private get overview(): MeasureOverview | undefined {
    return this.resource.$extras.measureOverview
  }

  /**
   * The overview of its routine, when the controller computed it
   * ("$extras.routineOverview", docs/features/15-routine.md).
   */
  private get routine(): RoutineOverview | undefined {
    return this.resource.$extras.routineOverview
  }

  /**
   * A vivarium with whether the viewer owns it, for the pages that hide
   * the actions of the owner from a member (docs/features/11-sharing.md).
   */
  forViewer() {
    return {
      ...this.toObject(),
      isOwner: this.viewer.id === this.resource.userId,
    }
  }
}
