import type { HttpContext } from '@adonisjs/core/http'
import { Exception } from '@adonisjs/core/exceptions'

/**
 * Raised when a sensor takes a name already used on its vivarium by a
 * concurrent creation or renaming, after the validation of the name
 * (docs/features/12-sensors.md). Shown as an error on the name, as the
 * validation does.
 */
export default class DeviceNameTakenException extends Exception {
  static status = 409
  static code = 'E_DEVICE_NAME_TAKEN'
  static message = 'This name is already used on this vivarium'

  async handle(error: this, ctx: HttpContext) {
    ctx.session.flashInputErrors({ name: ctx.i18n.t(`errors.${error.code}`, {}, error.message) })
    return ctx.response.redirect().back()
  }
}
