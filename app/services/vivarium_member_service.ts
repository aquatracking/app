import User from '#models/user'
import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import { isUniqueViolation } from '#database/errors'
import VivariumMember from '#models/vivarium_member'
import VivariumMemberAlreadyExistsException from '#exceptions/vivarium_member_already_exists_exception'

/**
 * Members of a shared vivarium, callable outside HTTP
 * (docs/features/11-sharing.md). The caller authorizes with
 * VivariumPolicy and validates the email (addMemberValidator).
 */
export class VivariumMemberService {
  /**
   * Members of the vivarium with their account, from the oldest.
   */
  list(vivarium: Vivarium) {
    return vivarium
      .related('members')
      .query()
      .preload('user')
      .orderBy('created_at', 'asc')
      .orderBy('id', 'asc')
  }

  /**
   * Shares the vivarium with the account of the email, at once. Refused
   * when it was archived after the request was authorized
   * (Vivarium.lockUnarchived), or when a concurrent addition of the same
   * account came first.
   *
   * @throws ArchivedVivariumException when it was archived meanwhile
   * @throws VivariumMemberAlreadyExistsException when the account became a member meanwhile
   */
  async add(vivarium: Vivarium, email: string) {
    const user = await User.findByOrFail('email', email)
    return db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      try {
        return await VivariumMember.create(
          { vivariumId: vivarium.id, userId: user.id },
          { client: trx }
        )
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new VivariumMemberAlreadyExistsException()
        }
        throw error
      }
    })
  }

  /**
   * Removes a member: the readings they recorded stay.
   */
  async remove(member: VivariumMember) {
    await member.delete()
  }

  /**
   * The user stops being a member of the vivarium.
   */
  async leave(vivarium: Vivarium, user: User) {
    await VivariumMember.query()
      .where('vivarium_id', vivarium.id)
      .where('user_id', user.id)
      .delete()
  }
}
