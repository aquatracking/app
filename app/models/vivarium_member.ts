import User from '#models/user'
import { belongsTo } from '@adonisjs/lucid/orm'
import { compose } from '@adonisjs/core/helpers'
import { VivariumMemberSchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'

/**
 * A user, other than the owner, with whom a vivarium is shared
 * (docs/CONTEXT.md, "Membre"). Its creation date is when the user became
 * a member.
 */
export default class VivariumMember extends compose(VivariumMemberSchema, withUuidV7) {
  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
