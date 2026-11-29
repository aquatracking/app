import { compose } from '@adonisjs/core/helpers'
import type { Scope } from '#models/connected_app'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import { OauthAuthorizationCodeSchema } from '#database/schema'
import { withOneTimeToken } from '#models/mixins/with_one_time_token'

/**
 * One-time OAuth authorization code, valid 5 minutes
 * (docs/features/08-mcp.md): what the user granted, waiting for the
 * client to exchange it for tokens.
 */
export default class OauthAuthorizationCode extends compose(
  OauthAuthorizationCodeSchema,
  withUuidV7,
  withOneTimeToken
) {
  declare scopes: Scope[]
}
