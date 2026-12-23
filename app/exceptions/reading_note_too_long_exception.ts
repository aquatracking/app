import type { HttpContext } from '@adonisjs/core/http'
import { Exception } from '@adonisjs/core/exceptions'
import { READING_NOTE_MAX_LENGTH } from '#validators/reading'

/**
 * Raised when two readings become one and their notes, joined, exceed
 * the length of a note (docs/features/20-activity.md). Shown as an error
 * on the note of the form, which stays open: nothing is saved.
 */
export default class ReadingNoteTooLongException extends Exception {
  static status = 422
  static code = 'E_READING_NOTE_TOO_LONG'
  static message = 'The notes of the two readings are too long to be joined'

  async handle(error: this, ctx: HttpContext) {
    ctx.session.flashInputErrors({
      note: ctx.i18n.t(`errors.${error.code}`, { max: READING_NOTE_MAX_LENGTH }, error.message),
    })
    return ctx.response.redirect().back()
  }
}
