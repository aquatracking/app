import { BaseTransformer } from '@adonisjs/core/transformers'
import type VivariumMember from '#models/vivarium_member'

/**
 * A member on the members page of a vivarium (docs/features/11-sharing.md).
 * "user" must be preloaded.
 */
export default class VivariumMemberTransformer extends BaseTransformer<VivariumMember> {
  /**
   * As every member sees the others: their name, not their email.
   */
  toObject() {
    return {
      id: this.resource.id,
      displayName: this.resource.user.displayName,
      memberSince: this.resource.createdAt.toUTC().toISO()!,
    }
  }

  /**
   * As the owner sees them, with their email.
   */
  forOwner() {
    return { ...this.toObject(), email: this.resource.user.email }
  }
}
