import type { HttpContext } from '@adonisjs/core/http'
import { Exception } from '@adonisjs/core/exceptions'

/**
 * Why the client of an authorization request could not be established.
 */
export type InvalidOauthClientReason =
  | 'invalid_client_id'
  | 'invalid_redirect_uri'
  | 'invalid_client_document'
  | 'unreachable_client_document'

/**
 * Raised when the client of an authorization request or its redirect URI
 * cannot be established (docs/features/08-mcp.md). The error is shown on
 * a page of the instance: the redirect URI is not trusted, so nothing is
 * sent to it.
 */
export default class InvalidOauthClientException extends Exception {
  static status = 400
  static code = 'E_INVALID_OAUTH_CLIENT'

  constructor(readonly reason: InvalidOauthClientReason) {
    super(`Invalid OAuth client: ${reason}`)
  }

  async handle(error: this, ctx: HttpContext) {
    return ctx.response
      .status(400)
      .send(await ctx.inertia.render('oauth/error', { reason: error.reason }))
  }
}
