import type User from '#models/user'
import type ConnectedApp from '#models/connected_app'
import { AuthorizationResponse, BasePolicy } from '@adonisjs/bouncer'

/**
 * Only the user who connected an app sees or revokes it. Anyone else,
 * administrators included, gets a 404 (docs/features/08-mcp.md).
 */
export default class ConnectedAppPolicy extends BasePolicy {
  revoke(user: User, app: ConnectedApp) {
    return user.id === app.userId
      ? AuthorizationResponse.allow()
      : AuthorizationResponse.deny('Not found', 404)
  }
}
