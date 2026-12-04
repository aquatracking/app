import { inject } from '@adonisjs/core'
import env from '#start/env'
import type { DeviceToken } from '#middleware/inertia_middleware'
import Device from '#models/device'
import Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { DeviceService } from '#services/device_service'
import { urlFor } from '@adonisjs/core/services/url_builder'
import DeviceTransformer from '#transformers/device_transformer'
import VivariumTransformer from '#transformers/vivarium_transformer'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { DeviceMeasureService } from '#services/device_measure_service'
import { ReadingService } from '#services/reading_service'
import { deviceNameValidator, devicePeriodValidator } from '#validators/device'

/**
 * Sensors of a vivarium (docs/features/12-sensors.md): the page, seen by
 * the owner and the members, and the management of the sensors by the
 * owner. A token is shown once, never stored in clear.
 */
@inject()
export default class DevicesController {
  constructor(
    protected deviceService: DeviceService,
    protected deviceMeasureService: DeviceMeasureService,
    protected trackedMeasureService: TrackedMeasureService,
    protected readingService: ReadingService
  ) {}

  /**
   * The sensors page. The owner also gets the Home Assistant guide and
   * the token shown once, flashed (InertiaMiddleware.flash). With
   * "?deviceId=…&from=…&to=…" (partial reload of "periodCount" alone, the
   * other props being lazy), the number of measures of a sensor over a
   * period, announced before deleting them.
   */
  async index({ params, auth, bouncer, request, inertia }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const owner = await bouncer.with(VivariumPolicy).allows('manage', vivarium)

    return inertia.render('devices/index', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      devices: async () => DeviceTransformer.transform(await this.deviceService.list(vivarium)),
      isOwner: owner,
      deviceTypes: async () => {
        const types = await this.readingService.measuredTypes(vivarium, 'device')
        return types.map(({ code }) => ({ code }))
      },
      guide: async () => {
        if (!owner) {
          return null
        }
        const tracked = await this.trackedMeasureService.list(vivarium)
        return {
          url: urlFor('device_api.store', {}, { prefixUrl: env.get('APP_URL') }),
          parameters: tracked.map(({ measureType }) => ({
            code: measureType.code,
            unit: measureType.unit,
          })),
        }
      },
      periodCount: inertia.optional(async () => {
        const deviceId = request.input('deviceId')
        const devices = await Device.query().where('vivarium_id', vivarium.id)
        const device = devices.find(({ id }) => id === deviceId)
        if (!device) {
          return null
        }
        const [error, period] = await devicePeriodValidator.tryValidate(request.all(), {
          meta: { timezone: user.timezone },
        })
        if (error) {
          return null
        }
        return {
          deviceId: device.id,
          count: await this.deviceMeasureService.countPeriod(device, {
            from: period.from,
            to: period.to,
            code: period.type,
          }),
        }
      }),
    })
  }

  async store({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('configureDevices', vivarium)
    const { name } = await request.validateUsing(deviceNameValidator, {
      meta: { vivariumId: vivarium.id, deviceId: null },
    })

    const { device, token } = await this.deviceService.create(vivarium, name)

    this.showToken(session, device, token)
    session.notify('success', i18n.t('devices.created', { name: device.name }))
    return response.redirect().toRoute('devices.index', { id: vivarium.id })
  }

  async update({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const { vivarium, device } = await this.find(params)
    await bouncer.with(VivariumPolicy).authorize('configureDevices', vivarium)
    const { name } = await request.validateUsing(deviceNameValidator, {
      meta: { vivariumId: vivarium.id, deviceId: device.id },
    })

    await this.deviceService.rename(vivarium, device, name)

    session.notify('success', i18n.t('devices.renamed', { name }))
    return response.redirect().toRoute('devices.index', { id: vivarium.id })
  }

  /**
   * A new token for an active sensor: the previous one stops working.
   */
  async regenerateToken({ params, bouncer, response, session, i18n }: HttpContext) {
    const { vivarium, device } = await this.find(params)
    await bouncer.with(VivariumPolicy).authorize('configureDevices', vivarium)

    const token = await this.deviceService.regenerateToken(vivarium, device)

    this.showToken(session, device, token)
    session.notify('success', i18n.t('devices.token_regenerated', { name: device.name }))
    return response.redirect().toRoute('devices.index', { id: vivarium.id })
  }

  async disable({ params, bouncer, response, session, i18n }: HttpContext) {
    const { vivarium, device } = await this.find(params)
    await bouncer.with(VivariumPolicy).authorize('disableDevices', vivarium)

    await this.deviceService.disable(device)

    session.notify('success', i18n.t('devices.disabled', { name: device.name }))
    return response.redirect().toRoute('devices.index', { id: vivarium.id })
  }

  /**
   * Re-enables a disabled sensor with a new token.
   */
  async enable({ params, bouncer, response, session, i18n }: HttpContext) {
    const { vivarium, device } = await this.find(params)
    await bouncer.with(VivariumPolicy).authorize('configureDevices', vivarium)

    const token = await this.deviceService.enable(vivarium, device)

    this.showToken(session, device, token)
    session.notify('success', i18n.t('devices.enabled', { name: device.name }))
    return response.redirect().toRoute('devices.index', { id: vivarium.id })
  }

  /**
   * Deletes a sensor without measures; one with measures is refused.
   */
  async destroy({ params, bouncer, response, session, i18n }: HttpContext) {
    const { vivarium, device } = await this.find(params)
    await bouncer.with(VivariumPolicy).authorize('disableDevices', vivarium)

    await this.deviceService.destroy(device)

    session.notify('success', i18n.t('devices.deleted', { name: device.name }))
    return response.redirect().toRoute('devices.index', { id: vivarium.id })
  }

  /**
   * The vivarium and its sensor of the URL; a sensor of another vivarium
   * is not found.
   */
  private async find(params: Record<string, string>) {
    const vivarium = await Vivarium.findOrFail(params.id)
    const device = await Device.query()
      .where('vivarium_id', vivarium.id)
      .where('id', params.deviceId)
      .firstOrFail()
    return { vivarium, device }
  }

  private showToken(session: HttpContext['session'], device: Device, token: string) {
    const shown: DeviceToken = { deviceId: device.id, deviceName: device.name, token }
    session.flash('deviceToken', shown)
  }
}
