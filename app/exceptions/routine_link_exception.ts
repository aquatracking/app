import type { HttpContext } from '@adonisjs/core/http'
import { Exception } from '@adonisjs/core/exceptions'

/**
 * Raised when the recurring task or the planned entry a log entry
 * completes is not one of its vivarium in its category, or no longer
 * exists, read under lock in the transaction that saves the entry
 * (docs/features/15-routine.md). Shown as an error on the "Completes"
 * field of the form, which stays open: nothing is saved.
 */
export default class RoutineLinkException extends Exception {
  static status = 422

  /**
   * @param field The field of the form: "recurringTaskId" or
   * "plannedEntryId".
   * @param code "E_RECURRING_TASK_NOT_FOUND", "E_PLANNED_ENTRY_NOT_FOUND"
   * or "E_ROUTINE_CATEGORY", the translation of its message.
   */
  constructor(
    readonly field: 'recurringTaskId' | 'plannedEntryId',
    code: 'E_RECURRING_TASK_NOT_FOUND' | 'E_PLANNED_ENTRY_NOT_FOUND' | 'E_ROUTINE_CATEGORY'
  ) {
    super(`The ${field} field does not designate one of the vivarium in this category`, { code })
  }

  get isNotFound() {
    return this.code !== 'E_ROUTINE_CATEGORY'
  }

  async handle(error: this, ctx: HttpContext) {
    ctx.session.flashInputErrors({
      [error.field]: ctx.i18n.t(`errors.${error.code}`, {}, error.message),
    })
    return ctx.response.redirect().back()
  }
}
