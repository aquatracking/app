import vine from '@vinejs/vine'
import { email } from '#validators/user'
import { memberEmail, type MemberEmailMeta } from '#validators/rules/member_email'

/**
 * Sharing a vivarium with the account of an email
 * (docs/features/10-sharing.md).
 */
export const addMemberValidator = vine.withMetaData<MemberEmailMeta>().create({
  email: email().use(memberEmail()),
})
