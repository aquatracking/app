import { Exception } from '@adonisjs/core/exceptions'

/**
 * Error codes of OAuth (RFC 6749) of an authorization request, and of a
 * token request.
 */
export type AuthorizationErrorCode =
  'invalid_request' | 'invalid_scope' | 'invalid_target' | 'unsupported_response_type'
export type OAuthErrorCode = AuthorizationErrorCode | 'invalid_grant' | 'unsupported_grant_type'

/**
 * An OAuth error of a request whose client is established
 * (docs/features/08-mcp.md): shown on a page of the instance by the
 * authorization endpoint, sent as JSON with a 400 by the token endpoint.
 */
export default class OauthException extends Exception {
  static status = 400
  static code = 'E_OAUTH'

  constructor(
    readonly error: OAuthErrorCode,
    readonly description: string
  ) {
    super(`${error}: ${description}`)
  }

  /**
   * The body of a token endpoint error.
   */
  toJSON() {
    return { error: this.error, error_description: this.description }
  }
}
