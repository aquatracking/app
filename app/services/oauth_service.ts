import env from '#start/env'
import { DateTime } from 'luxon'
import type User from '#models/user'
import { inject } from '@adonisjs/core'
import { createHash } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import string from '@adonisjs/core/helpers/string'
import { isUniqueViolation } from '#database/errors'
import { urlFor } from '@adonisjs/core/services/url_builder'
import type { AccessToken } from '@adonisjs/auth/access_tokens'
import OauthException from '#exceptions/oauth_exception'
import { hashToken } from '#models/mixins/with_one_time_token'
import OauthAuthorizationCode from '#models/oauth_authorization_code'
import ConnectedApp, { ACCESS_TOKEN_LIFETIME, SCOPES, type Scope } from '#models/connected_app'
import type { OAuthClient } from '#services/client_metadata_service'
import { ConnectedAppService } from '#services/connected_app_service'

/**
 * An authorization request whose client is established, waiting for the
 * consent of the user.
 */
export interface AuthorizationRequest {
  client: OAuthClient
  scopes: Scope[]
  codeChallenge: string
  state: string | null
}

/**
 * Body of a successful token response (RFC 6749).
 */
export interface TokenResponse {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  refresh_token: string
  scope: string
}

const CODE_LIFETIME = { minutes: 5 }
const MAX_STATE_LENGTH = 512

/**
 * PKCE (RFC 7636): a S256 challenge is the base64url SHA-256 of a
 * verifier of 43 to 128 unreserved characters.
 */
const CODE_CHALLENGE = /^[A-Za-z0-9_-]{43}$/
const CODE_VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/

/**
 * The built-in OAuth 2.1 authorization server of the assistants
 * (docs/features/08-mcp.md, ADR 0008): authorization code with PKCE S256,
 * resource indicator (RFC 8707), "iss" in the authorization response
 * (RFC 9207) and one-time refresh tokens. Public clients only, identified
 * by their metadata document (ClientMetadataService).
 */
@inject()
export class OAuthService {
  constructor(protected connectedAppService: ConnectedAppService) {}

  /**
   * The issuer: the public URL of the instance, compared as is by the
   * clients.
   */
  issuer() {
    return env.get('APP_URL')
  }

  /**
   * The protected resource: the MCP server of the instance.
   */
  resource() {
    return urlFor('mcp.handle', {}, { prefixUrl: env.get('APP_URL') })
  }

  /**
   * Protected resource metadata (RFC 9728).
   */
  protectedResourceMetadata() {
    return {
      resource: this.resource(),
      authorization_servers: [this.issuer()],
      scopes_supported: [...SCOPES],
      bearer_methods_supported: ['header'],
    }
  }

  /**
   * Authorization server metadata (RFC 8414).
   */
  authorizationServerMetadata() {
    const prefixUrl = env.get('APP_URL')
    return {
      issuer: this.issuer(),
      authorization_endpoint: urlFor('oauth_authorizations.show', {}, { prefixUrl }),
      token_endpoint: urlFor('oauth_tokens.store', {}, { prefixUrl }),
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
      scopes_supported: [...SCOPES],
    }
  }

  /**
   * Checks the parameters of an authorization request whose client and
   * redirect URI are established. Without "scope", the client asks for
   * reading and writing; "write" implies "read". The "state", kept in the
   * session until the answer, is limited in length.
   *
   * @throws OauthException, shown on a page of the instance
   */
  parseAuthorizationRequest(
    client: OAuthClient,
    params: Record<string, unknown>
  ): AuthorizationRequest {
    if (params.response_type !== 'code') {
      throw new OauthException('unsupported_response_type', 'response_type must be "code"')
    }
    if (
      typeof params.code_challenge !== 'string' ||
      !CODE_CHALLENGE.test(params.code_challenge) ||
      params.code_challenge_method !== 'S256'
    ) {
      throw new OauthException('invalid_request', 'A S256 code_challenge is required')
    }
    if (params.resource !== this.resource()) {
      throw new OauthException('invalid_target', `resource must be ${this.resource()}`)
    }
    if (
      params.state !== undefined &&
      (typeof params.state !== 'string' || params.state.length > MAX_STATE_LENGTH)
    ) {
      throw new OauthException(
        'invalid_request',
        `state must be at most ${MAX_STATE_LENGTH} characters`
      )
    }
    return {
      client,
      scopes: this.parseScopes(params.scope),
      codeChallenge: params.code_challenge,
      state: typeof params.state === 'string' ? params.state : null,
    }
  }

  /**
   * Creates the code of a consent and returns it. The rights granted are
   * those requested, or reading only when the user chose so.
   */
  async createCode(user: User, request: AuthorizationRequest, readOnly: boolean) {
    const { token, tokenHash } = OauthAuthorizationCode.generateToken()
    const scopes: Scope[] = readOnly ? ['read'] : request.scopes

    await db.transaction(async (trx) => {
      await OauthAuthorizationCode.query({ client: trx })
        .where('user_id', user.id)
        .where('expires_at', '<=', DateTime.now().toSQL())
        .delete()
      await OauthAuthorizationCode.create(
        {
          userId: user.id,
          tokenHash,
          clientId: request.client.clientId,
          clientName: request.client.clientName,
          redirectUri: request.client.redirectUri,
          codeChallenge: request.codeChallenge,
          scopes,
          expiresAt: DateTime.now().plus(CODE_LIFETIME),
        },
        { client: trx }
      )
    })
    return token
  }

  /**
   * The URL of the redirect URI with the response parameters, the "state"
   * of the request and the issuer.
   */
  redirectUrl(request: AuthorizationRequest, parameters: Record<string, string>) {
    const url = new URL(request.client.redirectUri)
    for (const [key, value] of Object.entries(parameters)) {
      url.searchParams.set(key, value)
    }
    if (request.state !== null) {
      url.searchParams.set('state', request.state)
    }
    url.searchParams.set('iss', this.issuer())
    return url.toString()
  }

  /**
   * Answers a token request ("authorization_code" or "refresh_token").
   *
   * @throws OauthException
   */
  token(params: Record<string, unknown>): Promise<TokenResponse> {
    if (params.grant_type === 'authorization_code') {
      return this.exchangeCode(params)
    }
    if (params.grant_type === 'refresh_token') {
      return this.refresh(params)
    }
    throw new OauthException(
      'unsupported_grant_type',
      'grant_type must be "authorization_code" or "refresh_token"'
    )
  }

  /**
   * Exchanges a code for tokens. The code is used up at its first
   * presentation, whatever its outcome. The connected app of the user for
   * this client is replaced: the previous one and its tokens are deleted.
   */
  protected async exchangeCode(params: Record<string, unknown>) {
    const {
      code,
      code_verifier: verifier,
      client_id: clientId,
      redirect_uri: redirectUri,
    } = this.requireStrings(params, ['code', 'code_verifier', 'client_id', 'redirect_uri'])
    this.assertResource(params.resource)

    const outcome = await db.transaction(async (trx) => {
      const row = await OauthAuthorizationCode.query({ client: trx })
        .where('token_hash', hashToken(code))
        .forUpdate()
        .first()
      if (!row) {
        return { error: 'Unknown or already used code' }
      }
      /**
       * Deleted before any check, and the transaction is committed even
       * when one fails: a code is presented only once. The lock on the
       * code is held until the connected app exists, which a password
       * reset waits for (ConnectedAppService.revokeAll).
       */
      await row.useTransaction(trx).delete()
      if (row.expiresAt <= DateTime.now()) {
        return { error: 'Expired code' }
      }
      if (row.clientId !== clientId || row.redirectUri !== redirectUri) {
        return { error: 'The code was issued to another client or redirect_uri' }
      }
      if (!CODE_VERIFIER.test(verifier) || this.challengeOf(verifier) !== row.codeChallenge) {
        return { error: 'Invalid code_verifier' }
      }

      /**
       * In a savepoint: when two codes of the same user and client are
       * exchanged at once, the second insertion breaks the unique index
       * and only the savepoint is rolled back, not the deletion of the
       * code.
       */
      try {
        return await trx.transaction(async (savepoint) => {
          await ConnectedApp.query({ client: savepoint })
            .where('user_id', row.userId)
            .where('client_id', row.clientId)
            .delete()
          const refreshToken = this.generateRefreshToken()
          const app = await ConnectedApp.create(
            {
              userId: row.userId,
              clientId: row.clientId,
              clientName: row.clientName,
              scopes: row.scopes,
              refreshTokenHash: hashToken(refreshToken),
            },
            { client: savepoint }
          )
          return { app, refreshToken }
        })
      } catch (error) {
        if (isUniqueViolation(error)) {
          return { error: 'Concurrent authorization of the same client' }
        }
        throw error
      }
    })

    if ('error' in outcome) {
      throw new OauthException('invalid_grant', outcome.error)
    }
    return this.tokenResponse(
      outcome.app,
      await this.issueAccessToken(outcome.app),
      outcome.refreshToken
    )
  }

  /**
   * Rotates the refresh token of a connected app and issues a new access
   * token. The refresh token presented is no longer accepted afterwards.
   *
   * The access token is created first: when its creation fails, nothing
   * has changed and the assistant can refresh again. The rotation is then
   * a conditional update: of two concurrent refreshes with the same
   * token, only one replaces it, and the other one's access token is
   * deleted.
   */
  protected async refresh(params: Record<string, unknown>) {
    const { refresh_token: presented, client_id: clientId } = this.requireStrings(params, [
      'refresh_token',
      'client_id',
    ])
    this.assertResource(params.resource)
    const refused = new OauthException('invalid_grant', 'Unknown, used or expired refresh_token')

    const presentedHash = hashToken(presented)
    const app = await ConnectedApp.findBy('refresh_token_hash', presentedHash)
    if (!app || app.clientId !== clientId) {
      throw refused
    }
    if (app.isExpired) {
      await app.delete()
      throw refused
    }

    const accessToken = await this.issueAccessToken(app)
    const refreshToken = this.generateRefreshToken()
    const rotated = await ConnectedApp.query()
      .where('id', app.id)
      .where('refresh_token_hash', presentedHash)
      .update({ refresh_token_hash: hashToken(refreshToken) })
    if (Number(rotated[0]) !== 1) {
      await ConnectedApp.accessTokens.delete(app, accessToken.identifier)
      throw refused
    }
    return this.tokenResponse(app, accessToken, refreshToken)
  }

  /**
   * Issues an access token to the connected app, after deleting its
   * expired ones.
   */
  protected async issueAccessToken(app: ConnectedApp) {
    await this.connectedAppService.deleteExpiredAccessTokens(app)
    return ConnectedApp.accessTokens.create(app, app.scopes)
  }

  protected tokenResponse(
    app: ConnectedApp,
    accessToken: AccessToken,
    refreshToken: string
  ): TokenResponse {
    return {
      access_token: accessToken.value!.release(),
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_LIFETIME,
      refresh_token: refreshToken,
      scope: app.scopes.join(' '),
    }
  }

  protected parseScopes(value: unknown): Scope[] {
    if (value === undefined || value === null || value === '') {
      return ['read', 'write']
    }
    const requested = typeof value === 'string' ? value.split(' ').filter(Boolean) : null
    if (!requested || requested.some((scope) => !SCOPES.includes(scope as Scope))) {
      throw new OauthException('invalid_scope', 'scope must be "read" or "read write"')
    }
    return requested.includes('write') ? ['read', 'write'] : ['read']
  }

  protected assertResource(value: unknown) {
    if (value !== this.resource()) {
      throw new OauthException('invalid_target', `resource must be ${this.resource()}`)
    }
  }

  protected requireStrings<Key extends string>(params: Record<string, unknown>, keys: Key[]) {
    const values = {} as Record<Key, string>
    for (const key of keys) {
      const value = params[key]
      if (typeof value !== 'string' || value === '') {
        throw new OauthException('invalid_request', `${key} is required`)
      }
      values[key] = value
    }
    return values
  }

  protected challengeOf(verifier: string) {
    return createHash('sha256').update(verifier).digest('base64url')
  }

  protected generateRefreshToken() {
    return string.random(48)
  }
}
