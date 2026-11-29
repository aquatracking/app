import { DateTime } from 'luxon'
import User from '#models/user'
import { compose } from '@adonisjs/core/helpers'
import { belongsTo, scope } from '@adonisjs/lucid/orm'
import { ConnectedAppSchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'

/**
 * Rights of an assistant (docs/CONTEXT.md): "write" always comes with
 * "read", mirrored by the "connected_apps_scopes_check" constraint.
 */
export const SCOPES = ['read', 'write'] as const
export type Scope = (typeof SCOPES)[number]

/**
 * A connected app expires after 90 days without use (docs/CONTEXT.md).
 */
export const CONNECTED_APP_INACTIVITY = { days: 90 }

/**
 * Lifetime of an access token of an assistant, in seconds.
 */
export const ACCESS_TOKEN_LIFETIME = 3600

/**
 * Its last use is known to the hour.
 */
const LAST_USED_PRECISION = { hours: 1 }

/**
 * The authorization a user gave to the client of an assistant
 * (docs/features/08-mcp.md). The access tokens of the assistant are
 * issued to it, not to the user (ADR 0008): deleting it revokes them.
 */
export default class ConnectedApp extends compose(ConnectedAppSchema, withUuidV7) {
  declare scopes: Scope[]

  static accessTokens = DbAccessTokensProvider.forModel(ConnectedApp, {
    table: 'auth_access_tokens',
    type: 'mcp_access_token',
    prefix: 'mat_',
    expiresIn: ACCESS_TOKEN_LIFETIME,
  })

  /**
   * Connected apps unused for 90 days, counted from their creation when
   * never used: the rule of "isExpired", in SQL.
   */
  static expired = scope((query) => {
    query.whereRaw('coalesce(last_used_at, created_at) < ?', [
      DateTime.now().minus(CONNECTED_APP_INACTIVITY).toSQL()!,
    ])
  })

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  get canWrite() {
    return this.scopes.includes('write')
  }

  /**
   * Unused for 90 days, counted from its creation when never used.
   */
  get isExpired() {
    const lastActivity = this.lastUsedAt ?? this.createdAt
    return lastActivity < DateTime.now().minus(CONNECTED_APP_INACTIVITY)
  }

  /**
   * Records a call of the assistant, at most once per hour. Like
   * User.recordActivity, the conditional update leaves "updated_at".
   */
  async recordUse() {
    const threshold = DateTime.now().minus(LAST_USED_PRECISION)
    if (this.lastUsedAt && this.lastUsedAt > threshold) {
      return
    }

    const now = DateTime.now()
    await ConnectedApp.query()
      .where('id', this.id)
      .where((query) => {
        query.whereNull('last_used_at').orWhere('last_used_at', '<=', threshold.toSQL()!)
      })
      .update({ last_used_at: now.toSQL() })
    this.lastUsedAt = now
  }
}
