import { basename } from 'node:path'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { MeasureOverview } from '#services/tracked_measure_service'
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
   * A vivarium as shown on its cards, its dashboard and its form. The
   * image is served by a route protected by VivariumPolicy.
   */
  toObject() {
    const { imagePath } = this.resource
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
      ]),
      startedOn: this.resource.startedOn.toISODate()!,
      imageUrl: imagePath
        ? urlFor('vivarium_images.show', { id: this.resource.id, filename: basename(imagePath) })
        : null,
    }
  }

  /**
   * A vivarium on the cards of the home page and of the archived ones,
   * with its sharing and the instant of its last reading, null without
   * any. The query computes it ("withAggregate", as "lastMeasuredAt"). On
   * the home page, the number of its tracked measures out of limits and
   * to watch ("statusCounts", docs/features/10-target-ranges.md), and of
   * those stale and to measure ("dueCounts",
   * docs/features/14-measure-schedule.md), from its overview
   * (TrackedMeasureService.overviews); null on the archived ones.
   */
  forCard() {
    const lastMeasuredAt: Date | null = this.resource.$extras.lastMeasuredAt ?? null
    const overview = this.overview
    return {
      ...this.forDashboard(),
      lastMeasuredAt: lastMeasuredAt ? lastMeasuredAt.toISOString() : null,
      statusCounts: overview ? overview.statusCounts : null,
      dueCounts: overview
        ? { stale: overview.staleTypes.length, due: overview.dueTypes.length }
        : null,
    }
  }

  /**
   * A vivarium on its line of the "To do" list of the home page
   * (docs/features/14-measure-schedule.md): what its picture needs, and
   * the codes of its stale types and of its types to measure, from its
   * overview.
   */
  forTodo() {
    const { staleTypes, dueTypes } = this.overview!
    return { ...this.forNavigation(), staleTypes, dueTypes }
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
   * A vivarium in the selector of the sidebar, shown on every page of a
   * signed-in user (docs/ui.md).
   */
  forNavigation() {
    const { id, kind, name, imageUrl } = this.toObject()
    return { id, kind, name, imageUrl }
  }

  /**
   * The overview of its tracked measures, when the controller computed
   * it ("$extras.measureOverview").
   */
  private get overview(): MeasureOverview | undefined {
    return this.resource.$extras.measureOverview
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
