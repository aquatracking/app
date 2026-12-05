import type { I18n } from '@adonisjs/i18n'
import type Device from '#models/device'
import { assistantInstant } from '#mcp/context'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * A sensor as sent to an assistant, read-only (docs/features/12-sensors.md):
 * its name, state and last send, with the reasons of its refusals
 * translated. Never its token.
 */
export default class AssistantDeviceTransformer extends BaseTransformer<Device> {
  constructor(
    resource: Device,
    protected timezone: string,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    const device = this.resource
    return {
      name: device.name,
      disabled: device.isDisabled,
      lastSend: device.lastSentAt && {
        at: assistantInstant(device.lastSentAt, this.timezone),
        status: device.lastStatus,
        rejections: (device.lastRejections ?? []).map(({ type, reason }) => ({
          ...(type ? { code: type } : {}),
          reason,
          message: this.i18n.t(`devices.reasons.${reason}`, {
            type: type ? this.i18n.t(`measure_types.${type}.label`) : '',
          }),
        })),
      },
    }
  }
}
