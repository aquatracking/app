import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import OauthException from '#exceptions/oauth_exception'
import { OAuthService } from '#services/oauth_service'

/**
 * Token endpoint of the assistants (docs/features/08-mcp.md): exchanges
 * a code, or a refresh token, for tokens. Form-encoded, without cookie
 * nor CSRF token.
 */
@inject()
export default class OauthTokensController {
  constructor(protected oauthService: OAuthService) {}

  async store({ request, response }: HttpContext) {
    response.header('Cache-Control', 'no-store')
    try {
      return response.json(await this.oauthService.token(request.body()))
    } catch (error) {
      if (error instanceof OauthException) {
        return response.status(400).json(error.toJSON())
      }
      throw error
    }
  }
}
