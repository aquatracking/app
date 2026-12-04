import vine from '@vinejs/vine'
import User from '#models/user'
import VivariumMember from '#models/vivarium_member'

/**
 * The vivarium shared ("meta.vivariumId") and its owner ("meta.ownerId").
 */
export type MemberEmailMeta = { vivariumId: string; ownerId: string }

/**
 * Accepts the email of an account of the instance (stored in lowercase)
 * that is neither the owner nor already a member of the vivarium
 * (docs/features/11-sharing.md).
 */
export const memberEmail = vine.createRule(
  async (value, _, field) => {
    if (typeof value !== 'string') {
      return
    }
    const { vivariumId, ownerId } = field.meta as MemberEmailMeta

    const user = await User.findBy('email', value)
    if (!user) {
      field.report('No account uses this email', 'memberEmail.unknown', field)
      return
    }
    if (user.id === ownerId) {
      field.report('The owner already has access', 'memberEmail.owner', field)
      return
    }
    const membership = await VivariumMember.query()
      .where('vivarium_id', vivariumId)
      .where('user_id', user.id)
      .first()
    if (membership) {
      field.report('This user is already a member', 'memberEmail.member', field)
    }
  },
  { isAsync: true }
)
