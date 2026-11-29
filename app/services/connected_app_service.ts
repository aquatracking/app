import { DateTime } from 'luxon'
import type User from '#models/user'
import db from '@adonisjs/lucid/services/db'
import OauthAuthorizationCode from '#models/oauth_authorization_code'
import ConnectedApp from '#models/connected_app'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

/**
 * Connected apps of the assistants (docs/features/08-mcp.md), callable
 * outside HTTP. The caller authorizes with ConnectedAppPolicy.
 */
export class ConnectedAppService {
  /**
   * The connected apps of the user that have not expired, from the most
   * recent. The expired ones found are deleted.
   */
  async list(user: User) {
    await ConnectedApp.query()
      .where('user_id', user.id)
      .withScopes((scopes) => scopes.expired())
      .delete()
    return ConnectedApp.query().where('user_id', user.id).orderBy('created_at', 'desc')
  }

  /**
   * Deletes the connected app: its access tokens go with it, and its
   * refresh token stops working.
   */
  async revoke(app: ConnectedApp) {
    await app.delete()
  }

  /**
   * Deletes all the connected apps of the user and their pending codes,
   * when their password is reset (docs/features/02-auth-profile.md): a
   * code issued just before cannot create a connected app after.
   */
  async revokeAll(user: User, client?: TransactionClientContract) {
    /**
     * The codes first: an exchange under way holds the lock of its code,
     * so this deletion waits for it, then sees the connected app it
     * created, deleted next.
     */
    await OauthAuthorizationCode.query({ client }).where('user_id', user.id).delete()
    await ConnectedApp.query({ client }).where('user_id', user.id).delete()
  }

  async deleteExpiredAccessTokens(app: ConnectedApp) {
    await db
      .from('auth_access_tokens')
      .where('tokenable_id', app.id)
      .where('expires_at', '<=', DateTime.now().toSQL()!)
      .delete()
  }
}
