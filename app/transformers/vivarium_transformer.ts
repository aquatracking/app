import { basename } from 'node:path'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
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
   * to watch ("statusCounts", TrackedMeasureService.statusCounts); null on
   * the archived ones (docs/features/10-target-ranges.md).
   */
  forCard() {
    const lastMeasuredAt: Date | null = this.resource.$extras.lastMeasuredAt ?? null
    const statusCounts: { alert: number; watch: number } | null =
      this.resource.$extras.statusCounts ?? null
    return {
      ...this.forDashboard(),
      lastMeasuredAt: lastMeasuredAt ? lastMeasuredAt.toISOString() : null,
      statusCounts,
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
   * A vivarium in the selector of the sidebar, shown on every page of a
   * signed-in user (docs/ui.md).
   */
  forNavigation() {
    const { id, kind, name, imageUrl } = this.toObject()
    return { id, kind, name, imageUrl }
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
