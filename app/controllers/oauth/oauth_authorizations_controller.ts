import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { consentValidator } from '#validators/oauth'
import encryption from '@adonisjs/core/services/encryption'
import { ClientMetadataService } from '#services/client_metadata_service'
import { type AuthorizationRequest, OAuthService } from '#services/oauth_service'
import OauthException, { type AuthorizationErrorCode } from '#exceptions/oauth_exception'

/**
 * Purpose and lifetime of the encrypted pending request carried by the
 * consent form, between the consent page and its answer.
 */
const PENDING_REQUEST_PURPOSE = 'oauth_authorization_request'
const PENDING_REQUEST_LIFETIME = '10 minutes'

type PendingRequest = AuthorizationRequest & { userId: string }

/**
 * Authorization endpoint of the assistants (docs/features/08-mcp.md):
 * the consent page, then the answer of the user, sent back to the
 * client.
 */
@inject()
export default class OauthAuthorizationsController {
  constructor(
    protected oauthService: OAuthService,
    protected clientMetadataService: ClientMetadataService
  ) {}

  /**
   * Shows the consent page of a request. An invalid request is shown an
   * error page of the instance, never sent back to its redirect URI: with
   * client metadata documents, anyone can declare one, and an automatic
   * redirection would make the instance an open redirector (RFC 9700).
   */
  async show({ auth, request, response, inertia }: HttpContext) {
    const params = request.qs()
    const client = await this.clientMetadataService.resolve(params.client_id, params.redirect_uri)

    let authorization: AuthorizationRequest
    try {
      authorization = this.oauthService.parseAuthorizationRequest(client, params)
    } catch (error) {
      if (error instanceof OauthException) {
        return response.status(400).send(
          await inertia.render('oauth/error', {
            reason: error.error as AuthorizationErrorCode,
          })
        )
      }
      throw error
    }

    /**
     * The request goes with the form, encrypted for this user, rather
     * than in the session cookie, which its URLs could overflow: several
     * requests may be pending at once, in different tabs.
     */
    const pending: PendingRequest = { ...authorization, userId: auth.getUserOrFail().id }

    return inertia.render('oauth/authorize', {
      request: encryption.encrypt(pending, PENDING_REQUEST_LIFETIME, PENDING_REQUEST_PURPOSE),
      client: {
        name: client.clientName,
        host: client.host,
        redirectHost: new URL(client.redirectUri).host,
      },
      canWrite: authorization.scopes.includes('write'),
    })
  }

  /**
   * The answer of the user: a code sent to the client when allowed,
   * "access_denied" otherwise. The request is the one the consent page
   * was shown for, to this user, less than 10 minutes ago.
   */
  async store({ auth, request, response, inertia }: HttpContext) {
    const { request: encrypted, decision, access } = await request.validateUsing(consentValidator)
    const user = auth.getUserOrFail()
    const pending = encryption.decrypt<PendingRequest>(encrypted, PENDING_REQUEST_PURPOSE)
    if (!pending || pending.userId !== user.id) {
      return response
        .status(400)
        .send(await inertia.render('oauth/error', { reason: 'expired_request' as const }))
    }

    const parameters: Record<string, string> =
      decision === 'allow'
        ? { code: await this.oauthService.createCode(user, pending, access === 'read') }
        : { error: 'access_denied' }
    const url = this.oauthService.redirectUrl(pending, parameters)

    /**
     * An Inertia form follows redirections in the background: leaving
     * for the client takes a full page visit.
     */
    if (request.header('x-inertia')) {
      return inertia.location(url)
    }
    return response.redirect(url)
  }
}
