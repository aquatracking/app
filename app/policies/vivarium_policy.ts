import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import VivariumMember from '#models/vivarium_member'
import { AuthorizationResponse, BasePolicy } from '@adonisjs/bouncer'

/**
 * Access to a vivarium: its owner and its members see it, record its
 * readings and manage its photos; only its owner changes the rest of it (docs/features/11-sharing.md).
 * Anyone else gets a 404, as if it did not exist: its existence is not
 * revealed (docs/features/04-vivariums.md). A member trying an action of
 * the owner is refused with a notification. An archived vivarium is
 * read-only: its owner may only unarchive it and change its members
 * (removal only), other changes are refused with a notification.
 */
export default class VivariumPolicy extends BasePolicy {
  /**
   * Dashboard, activity, charts, photos, the members and the sensors pages.
   */
  async view(user: User, vivarium: Vivarium) {
    return this.access(user, vivarium)
  }

  /**
   * Creating, correcting or deleting a reading, or deleting measures of
   * the sensors, for the owner and the members. The same for adding,
   * editing, hiding or deleting a photo (docs/features/22-gallery.md),
   * except hiding or deleting the cover: "update", checked by
   * PhotoService with the vivarium locked.
   */
  async record(user: User, vivarium: Vivarium) {
    const access = await this.access(user, vivarium)
    if (!access.authorized) {
      return access
    }
    return this.unarchived(vivarium)
  }

  /**
   * Changing the vivarium (form, cover and its framing, tracked measures) or archiving it.
   */
  async update(user: User, vivarium: Vivarium) {
    const owner = await this.owner(user, vivarium)
    if (!owner.authorized) {
      return owner
    }
    return this.unarchived(vivarium)
  }

  /**
   * Pages of the owner that stay readable on an archived vivarium: the
   * tracked measures.
   */
  async manage(user: User, vivarium: Vivarium) {
    return this.owner(user, vivarium)
  }

  async unarchive(user: User, vivarium: Vivarium) {
    return this.owner(user, vivarium)
  }

  /**
   * Sharing the vivarium with one more user: not an archived one.
   */
  async addMember(user: User, vivarium: Vivarium) {
    return this.update(user, vivarium)
  }

  /**
   * Removing a member, archived vivarium included: it does not change the
   * vivarium.
   */
  async removeMember(user: User, vivarium: Vivarium) {
    return this.owner(user, vivarium)
  }

  /**
   * Creating, renaming and re-enabling a sensor, or giving it a new
   * token (docs/features/12-sensors.md): the owner, not on an archived
   * vivarium.
   */
  async configureDevices(user: User, vivarium: Vivarium) {
    return this.update(user, vivarium)
  }

  /**
   * Disabling a sensor or deleting one without measures, archived
   * vivarium included: cutting an access does not change the vivarium.
   */
  async disableDevices(user: User, vivarium: Vivarium) {
    return this.owner(user, vivarium)
  }

  /**
   * Deleting an inhabitant (docs/features/17-population.md): the owner,
   * not on an archived vivarium. Its card and its entries are changed by
   * the members too ("record").
   */
  async deleteInhabitant(user: User, vivarium: Vivarium) {
    return this.update(user, vivarium)
  }

  /**
   * A member leaves the vivarium, archived or not. The owner cannot: they
   * archive it.
   */
  async leave(user: User, vivarium: Vivarium) {
    const access = await this.access(user, vivarium)
    if (!access.authorized) {
      return access
    }
    if (user.id === vivarium.userId) {
      return AuthorizationResponse.deny('The owner cannot leave the vivarium').t(
        'errors.E_VIVARIUM_OWNER_CANNOT_LEAVE'
      )
    }
    return AuthorizationResponse.allow()
  }

  /**
   * The owner or a member, else a 404. The owner needs no query.
   */
  private async access(user: User, vivarium: Vivarium) {
    if (user.id === vivarium.userId) {
      return AuthorizationResponse.allow()
    }
    const membership = await VivariumMember.query()
      .where('vivarium_id', vivarium.id)
      .where('user_id', user.id)
      .first()
    return membership ? AuthorizationResponse.allow() : this.notFound()
  }

  /**
   * The owner; a member is refused with a notification, anyone else gets
   * a 404.
   */
  private async owner(user: User, vivarium: Vivarium) {
    const access = await this.access(user, vivarium)
    if (!access.authorized || user.id === vivarium.userId) {
      return access
    }
    return AuthorizationResponse.deny('Reserved to the owner of the vivarium').t(
      'errors.E_VIVARIUM_OWNER_ONLY'
    )
  }

  private unarchived(vivarium: Vivarium) {
    if (vivarium.isArchived) {
      return AuthorizationResponse.deny('This vivarium is archived').t('errors.E_VIVARIUM_ARCHIVED')
    }
    return AuthorizationResponse.allow()
  }

  private notFound() {
    return AuthorizationResponse.deny('Not found', 404)
  }
}
