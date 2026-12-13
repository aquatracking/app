import type User from '#models/user'

/**
 * Ids of the vivariums the user owns or is a member of, archived
 * included, as a subquery with named bindings: a name of a vivarium they
 * left, or never saw, is not suggested (docs/features/13-log.md,
 * docs/features/17-population.md).
 */
export function visibleVivariumIds(user: User) {
  return {
    sql: `select id from vivariums where user_id = :userId
      union select vivarium_id from vivarium_members where user_id = :userId`,
    bindings: { userId: user.id },
  }
}
