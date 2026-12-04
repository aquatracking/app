import { inject } from '@adonisjs/core'
import { errors as vineErrors } from '@vinejs/vine'
import type { HttpContext } from '@adonisjs/core/http'
import i18nManager from '@adonisjs/i18n/services/main'
import { deviceSendValidator } from '#validators/device'
import { DeviceMeasureService } from '#services/device_measure_service'

/**
 * Sends of the sensors (docs/features/12-sensors.md), authenticated by
 * DeviceAuthMiddleware: JSON in, JSON out, no session. The messages are
 * in the language of the owner of the vivarium, who reads them in Home
 * Assistant.
 */
@inject()
export default class DeviceApisController {
  constructor(protected deviceMeasureService: DeviceMeasureService) {}

  async store({ device, request, response, logger }: HttpContext) {
    const start = performance.now()
    let data
    try {
      data = await request.validateUsing(deviceSendValidator)
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        await this.deviceMeasureService.refuseInvalidBody(device!)
        logger.info(
          {
            deviceId: device!.id,
            vivariumId: device!.vivariumId,
            reasons: ['invalid_body'],
            durationMs: Math.round(performance.now() - start),
          },
          'device send refused'
        )
        return response.unprocessableEntity({ error: 'invalid_body', errors: error.messages })
      }
      throw error
    }

    const received = await this.deviceMeasureService.receive(device!, data)
    /**
     * Disabled or deleted meanwhile: refused as by DeviceAuthMiddleware.
     */
    if (!received) {
      return response
        .status(401)
        .header('WWW-Authenticate', 'Bearer')
        .json({ error: 'invalid_token' })
    }
    const { measuredAt, results, owner } = received
    const i18n = i18nManager.locale(owner.locale)
    const measures = results.map((result) =>
      result.status === 'stored'
        ? result
        : {
            ...result,
            message: i18n.t(`devices.reasons.${result.reason}`, {
              type: i18n.t(`measure_types.${result.type}.label`),
            }),
          }
    )
    const kept = results.some(({ status }) => status !== 'rejected')
    /**
     * Never the values nor the token (docs/features/12-sensors.md).
     */
    const count = (status: string) => results.filter((result) => result.status === status).length
    logger.info(
      {
        deviceId: device!.id,
        vivariumId: device!.vivariumId,
        stored: count('stored'),
        ignored: count('ignored'),
        rejected: count('rejected'),
        reasons: results.flatMap((result) =>
          result.status === 'stored' ? [] : [`${result.type}:${result.reason}`]
        ),
        durationMs: Math.round(performance.now() - start),
      },
      'device send'
    )
    return response.status(kept ? 200 : 422).json({ measuredAt: measuredAt.toISO(), measures })
  }
}
