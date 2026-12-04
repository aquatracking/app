import type Device from '#models/device'
import { iso } from '#helpers/instants'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * A sensor on the sensors page (docs/features/12-sensors.md), never its
 * token: its state, its last send with the reasons of its refusals
 * (codes, translated by the page), and whether it can be deleted (no
 * measure, "$extras.has_measures" of DeviceService.list).
 */
export default class DeviceTransformer extends BaseTransformer<Device> {
  toObject() {
    const device = this.resource
    return {
      id: device.id,
      name: device.name,
      disabled: device.isDisabled,
      lastSentAt: device.lastSentAt ? iso(device.lastSentAt) : null,
      lastStatus: device.lastStatus,
      lastRejections: device.lastRejections ?? [],
      hasMeasures: Boolean(device.$extras.has_measures),
    }
  }
}
