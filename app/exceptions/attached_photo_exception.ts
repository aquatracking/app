import type { HttpContext } from '@adonisjs/core/http'
import { Exception } from '@adonisjs/core/exceptions'

/**
 * Raised when changing the date of a photo attached to an entry of the
 * log, which follows that of the entry (docs/features/23-log-photos.md).
 * Shown as an error on the date of the form: nothing is saved.
 */
export default class AttachedPhotoException extends Exception {
  static status = 422
  static code = 'E_PHOTO_ATTACHED'
  static message = 'The date of an attached photo is that of its log entry'

  async handle(error: this, ctx: HttpContext) {
    ctx.session.flashInputErrors({
      takenOn: ctx.i18n.t(`errors.${error.code}`, {}, error.message),
    })
    return ctx.response.redirect().back()
  }
}
