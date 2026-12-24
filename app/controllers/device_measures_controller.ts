import { inject } from '@adonisjs/core'
import Device from '#models/device'
import Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { redirectToActivity } from '#helpers/window_return'
import { requestedActivity } from '#helpers/activity_context'
import { devicePeriodValidator } from '#validators/device'
import { DeviceMeasureService } from '#services/device_measure_service'

/**
 * Deletion of the measures of the sensors (docs/features/12-sensors.md), by the
 * owner and the members, as the readings: one measure from the activity, or a
 * period of one sensor from there or from the sensors page. A measure of a
 * sensor is never edited.
 */
@inject()
export default class DeviceMeasuresController {
  constructor(protected deviceMeasureService: DeviceMeasureService) {}

  /**
   * Deletes one measure of a sensor, then goes back to the activity, with the
   * same tab, filters and date.
   */
  async destroy({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)

    await this.deviceMeasureService.destroy(vivarium, params.measureId)

    session.notify('success', i18n.t('devices.measure_deleted'))
    return redirectToActivity({ request, response }, vivarium)
  }

  /**
   * Deletes the measures of a sensor over a period, optionally of one type,
   * then goes back to the sensors page, or to the activity when the window was
   * opened there.
   */
  async destroyPeriod({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const device = await Device.query()
      .where('vivarium_id', vivarium.id)
      .where('id', params.deviceId)
      .firstOrFail()
    const period = await request.validateUsing(devicePeriodValidator, {
      meta: { timezone: auth.getUserOrFail().timezone },
    })

    const count = await this.deviceMeasureService.destroyPeriod(vivarium, device, {
      from: period.from,
      to: period.to,
      code: period.type,
    })

    session.notify('success', i18n.t('devices.period_deleted', { count, name: device.name }))
    if (requestedActivity(request)) {
      return redirectToActivity({ request, response }, vivarium)
    }
    return response.redirect().toRoute('devices.index', { id: vivarium.id })
  }
}
