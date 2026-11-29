import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { OAuthService } from '#services/oauth_service'

/**
 * OAuth discovery documents of the MCP server (docs/features/08-mcp.md).
 */
@inject()
export default class OauthMetadataController {
  constructor(protected oauthService: OAuthService) {}

  /**
   * Protected resource metadata (RFC 9728).
   */
  async protectedResource({ response }: HttpContext) {
    return response.json(this.oauthService.protectedResourceMetadata())
  }

  /**
   * Authorization server metadata (RFC 8414).
   */
  async authorizationServer({ response }: HttpContext) {
    return response.json(this.oauthService.authorizationServerMetadata())
  }
}
