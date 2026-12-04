import type User from '#models/user'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class UserTransformer extends BaseTransformer<User> {
  toObject() {
    return this.pick(this.resource, ['id', 'firstName', 'lastName', 'email', 'isAdmin'])
  }

  /**
   * A row of the administration's list of users. Nothing about the
   * vivariums of the user but their number and the number of those shared
   * with other users (docs/features/03-admin.md,
   * docs/features/10-sharing.md). "invitedBy" must be preloaded and the
   * vivariums counted ("withCount('vivariums')", and those with members
   * as "sharedVivariumsCount").
   */
  forAdmin() {
    return {
      ...this.pick(this.resource, ['id', 'displayName', 'email', 'isAdmin']),
      invitedByName: this.resource.invitedBy?.displayName ?? null,
      createdAt: this.resource.createdAt.toUTC().toISO()!,
      lastSeenAt: this.resource.lastSeenAt?.toUTC().toISO() ?? null,
      vivariumsCount: Number(this.resource.$extras.vivariums_count),
      sharedVivariumsCount: Number(this.resource.$extras.sharedVivariumsCount),
    }
  }
}
