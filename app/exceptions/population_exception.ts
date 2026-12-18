import type { DateTime } from 'luxon'
import type { I18n } from '@adonisjs/i18n'
import type { HttpContext } from '@adonisjs/core/http'
import { Exception } from '@adonisjs/core/exceptions'

/**
 * Codes of the refusals of the population (docs/features/17-population.md),
 * each the translation "errors.<code>".
 */
export type PopulationCode =
  /**
   * The inhabitant of an entry is not one of the vivarium, or no longer
   * exists.
   */
  | 'E_INHABITANT_NOT_FOUND'
  | 'E_INHABITANT_NAME_TAKEN'
  | 'E_INHABITANT_BIRTH_FLORA'
  | 'E_INHABITANT_QUANTITY_REQUIRED'
  /**
   * "Jamais négatif": the entry written removes more than there is, or a
   * following entry would.
   */
  | 'E_POPULATION_NEGATIVE'
  | 'E_POPULATION_NEGATIVE_LATER'
  /**
   * "Rien à retirer": an entry without quantity after a number of 0.
   */
  | 'E_POPULATION_EMPTY'
  | 'E_POPULATION_EMPTY_LATER'
  /**
   * "Première entrée": the oldest entry of an inhabitant has a quantity.
   */
  | 'E_POPULATION_FIRST_WITHOUT_QUANTITY'
  | 'E_INHABITANT_UNCOUNTED_ENTRIES'
  | 'E_INHABITANT_HAS_ENTRIES'
  | 'E_INHABITANT_DESIGNATED'
  /**
   * A planned inhabitant (docs/features/18-planned-inhabitants.md): only
   * its arrival or its birth is planned or recorded, and its planned
   * arrival keeps its category and its inhabitant.
   */
  | 'E_INHABITANT_NOT_ARRIVED_PLAN'
  | 'E_INHABITANT_NOT_ARRIVED'
  | 'E_PLANNED_INHABITANT_FIXED'

/**
 * A change of the population refused by its rules, checked under lock in
 * the transaction of the change (docs/features/17-population.md): shown
 * as an error on a field of the form, which stays open, or as a
 * notification for a deletion. Nothing is saved.
 */
export default class PopulationException extends Exception {
  static status = 422

  /**
   * @param field The field of the form the error is shown on.
   * @param count The number of individuals at that moment.
   * @param at The instant of the following entry that would not hold.
   * @param notified Shown as a notification: a deletion has no form.
   */
  constructor(
    readonly field: string,
    code: PopulationCode,
    readonly details: { count?: number; at?: DateTime; notified?: boolean } = {}
  ) {
    super(`The population refuses this change (${code})`, { code })
  }

  get isNotFound() {
    return this.code === 'E_INHABITANT_NOT_FOUND'
  }

  /**
   * The message in the language of the user, with the date of the
   * following entry in their time zone.
   */
  translate(i18n: I18n, timezone: string) {
    const { count, at } = this.details
    const date = at
      ? new Intl.DateTimeFormat(i18n.locale, { dateStyle: 'long', timeZone: timezone }).format(
          at.toJSDate()
        )
      : undefined
    return i18n.t(`errors.${this.code}`, { count, date }, this.message)
  }

  async handle(error: this, ctx: HttpContext) {
    const message = error.translate(ctx.i18n, ctx.auth.user?.timezone ?? 'UTC')
    if (error.details.notified) {
      ctx.session.notify('error', message)
    } else {
      ctx.session.flashInputErrors({ [error.field]: message })
    }
    return ctx.response.redirect().back()
  }
}
