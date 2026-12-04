import Device from '#models/device'
import { Secret } from '@adonisjs/core/helpers'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import limiter from '@adonisjs/limiter/services/main'
import { errors as limiterErrors } from '@adonisjs/limiter'

/**
 * Sends per sensor and per minute.
 */
const DEVICE_SENDS_PER_MINUTE = 60

/**
 * Failed authentications of the sensors per IP and per minute. Only
 * failures count: the sensors of a home send from the same address. A
 * disabled sensor is refused without counting: its token is known, and
 * a sensor still plugged in must not get the others blocked.
 */
const DEVICE_FAILED_AUTHENTICATIONS_PER_MINUTE = 30

/**
 * Authenticates a send of a sensor (docs/features/12-sensors.md): the
 * access token of an active sensor, never a session. Limits the failed
 * authentications of each IP and the sends of each sensor.
 *
 * Checked with the access tokens provider of the model rather than a
 * guard of config/auth.ts, as the assistants (ADR 0008).
 */
export default class DeviceAuthMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const failures = limiter.use({
      requests: DEVICE_FAILED_AUTHENTICATIONS_PER_MINUTE,
      duration: '1 minute',
    })
    const failuresKey = `device_failed_auth_${ctx.request.ip()}`
    const counted = await failures.get(failuresKey)
    if (counted && counted.remaining <= 0) {
      throw new limiterErrors.E_TOO_MANY_REQUESTS(counted)
    }

    const device = await this.authenticate(ctx)
    if (!device) {
      await failures.increment(failuresKey)
      return this.unauthorized(ctx)
    }
    if (device.isDisabled) {
      return this.unauthorized(ctx)
    }

    await limiter
      .use({ requests: DEVICE_SENDS_PER_MINUTE, duration: '1 minute' })
      .consume(`device_${device.id}`)

    ctx.device = device
    return next()
  }

  private unauthorized(ctx: HttpContext) {
    return ctx.response
      .status(401)
      .header('WWW-Authenticate', 'Bearer')
      .json({ error: 'invalid_token' })
  }

  /**
   * The sensor of the bearer token, active or disabled; null for a
   * missing, malformed or unknown token.
   */
  private async authenticate(ctx: HttpContext) {
    const match = /^Bearer (\S+)$/.exec(ctx.request.header('authorization') ?? '')
    if (!match) {
      return null
    }
    const token = await Device.accessTokens.verify(new Secret(match[1]))
    if (!token) {
      return null
    }
    return Device.find(String(token.tokenableId))
  }
}

declare module '@adonisjs/core/http' {
  export interface HttpContext {
    /**
     * Sensor of a send, set by DeviceAuthMiddleware.
     */
    device?: Device
  }
}
