import env from '#start/env'
import { Secret } from '@adonisjs/core/helpers'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import limiter from '@adonisjs/limiter/services/main'
import { errors as limiterErrors } from '@adonisjs/limiter'
import ConnectedApp from '#models/connected_app'
import { urlFor } from '@adonisjs/core/services/url_builder'

/**
 * Calls of /mcp per connected app and per minute.
 */
const MCP_REQUESTS_PER_MINUTE = 60

/**
 * Failed authentications of /mcp per IP and per minute. Only failures
 * count: the assistants of all the users of an instance call from the
 * same few addresses of their provider, and checking a token writes its
 * last use, even when its secret is wrong.
 */
const MCP_FAILED_AUTHENTICATIONS_PER_MINUTE = 30

/**
 * Authenticates a call of the MCP server (docs/features/08-mcp.md): an
 * access token of a connected app, never a session (ADR 0008). Refuses
 * a browser request from another origin, limits the failed
 * authentications of each IP and the calls of each connected app, and
 * records its use.
 *
 * The tokens are checked with the access tokens provider of the model
 * rather than a guard of config/auth.ts: a second guard would make the
 * user of every request either a user or a connected app.
 */
export default class McpAuthMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const origin = ctx.request.header('origin')
    if (origin !== undefined && origin !== new URL(env.get('APP_URL')).origin) {
      return ctx.response.status(403).json({ error: 'Forbidden origin' })
    }

    const failures = limiter.use({
      requests: MCP_FAILED_AUTHENTICATIONS_PER_MINUTE,
      duration: '1 minute',
    })
    const failuresKey = `mcp_failed_auth_${ctx.request.ip()}`
    const counted = await failures.get(failuresKey)
    if (counted && counted.remaining <= 0) {
      throw new limiterErrors.E_TOO_MANY_REQUESTS(counted)
    }

    const app = await this.authenticate(ctx)
    if (!app) {
      await failures.increment(failuresKey)
      const metadata = urlFor('oauth.protected_resource', {}, { prefixUrl: env.get('APP_URL') })
      return ctx.response
        .status(401)
        .header('WWW-Authenticate', `Bearer resource_metadata="${metadata}"`)
        .json({ error: 'invalid_token' })
    }

    await limiter
      .use({ requests: MCP_REQUESTS_PER_MINUTE, duration: '1 minute' })
      .consume(`mcp_${app.id}`)
    await app.recordUse()

    ctx.connectedApp = app
    return next()
  }

  /**
   * The connected app of the bearer token, with its user. An expired
   * connected app is deleted.
   */
  private async authenticate(ctx: HttpContext) {
    const match = /^Bearer (\S+)$/.exec(ctx.request.header('authorization') ?? '')
    if (!match) {
      return null
    }
    const token = await ConnectedApp.accessTokens.verify(new Secret(match[1]))
    if (!token) {
      return null
    }
    const app = await ConnectedApp.query()
      .where('id', String(token.tokenableId))
      .preload('user')
      .first()
    if (!app) {
      return null
    }
    if (app.isExpired) {
      await app.delete()
      return null
    }
    return app
  }
}

declare module '@adonisjs/core/http' {
  export interface HttpContext {
    /**
     * Connected app of a call of the MCP server, set by McpAuthMiddleware.
     */
    connectedApp?: ConnectedApp
  }
}
