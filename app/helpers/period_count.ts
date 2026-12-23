import Device from '#models/device'
import type Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import { devicePeriodValidator } from '#validators/device'
import type { DeviceMeasureService } from '#services/device_measure_service'

/**
 * The number of measures of a sensor over a period, announced before
 * deleting them (docs/features/12-sensors.md): the "periodCount" prop,
 * reloaded alone by the window with "periodDevice", "periodFrom",
 * "periodTo" and "periodType", names that are no filter of the page it is
 * opened on. Null for another sensor or an invalid period.
 */
export async function periodCount(
  { request, auth }: Pick<HttpContext, 'request' | 'auth'>,
  service: DeviceMeasureService,
  vivarium: Vivarium
) {
  const { periodDevice, periodFrom, periodTo, periodType } = request.qs()
  const devices = await Device.query().where('vivarium_id', vivarium.id)
  const device = devices.find(({ id }) => id === periodDevice)
  if (!device) {
    return null
  }
  const [error, period] = await devicePeriodValidator.tryValidate(
    { from: periodFrom, to: periodTo, type: periodType || null },
    { meta: { timezone: auth.getUserOrFail().timezone } }
  )
  if (error) {
    return null
  }
  const count = await service.countPeriod(device, {
    from: period.from,
    to: period.to,
    code: period.type,
  })
  return { deviceId: device.id, count }
}
