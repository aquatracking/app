import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import { pageQs } from '#helpers/page_qs'
import { redirectToActivity, redirectToCreated } from '#helpers/activity_context'
import {
  redirectToInhabitant,
  redirectToPopulation,
  redirectToRoutine,
} from '#helpers/routine_return'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { logEntryValidator } from '#validators/log_entry'
import { LogEntryService } from '#services/log_entry_service'
import type LogEntry from '#models/log_entry'

/**
 * Entries of the log of a vivarium (docs/features/13-log.md), shown by the
 * activity page (docs/features/20-activity.md): created, edited and deleted by its owner and its members. No change on
 * an archived vivarium.
 */
@inject()
export default class LogEntriesController {
  constructor(protected logEntryService: LogEntryService) {}

  /**
   * Saves a new entry, then goes back to the dashboard, or to the start
   * of the activity when it was created from there ("activity",
   * docs/features/20-activity.md), or to the "To do" page or the global
   * agenda ("from=todo", "from=agenda",
   * docs/features/15-routine.md), or to the population or the page of
   * an inhabitant ("from=population", "from=inhabitant",
   * docs/features/17-population.md).
   */
  async store({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const user = auth.getUserOrFail()
    const data = await request.validateUsing(logEntryValidator, {
      meta: this.validationMeta(user.timezone, vivarium),
    })

    const { remainingPlanned } = await this.logEntryService.create(vivarium, user, data)

    const created = i18n.t('log.entry.created')
    session.notify(
      'success',
      remainingPlanned === null
        ? created
        : i18n.t('population.notifications.remaining_planned', {
            entry: created,
            count: remainingPlanned,
          })
    )
    if (
      redirectToCreated({ request, response }, vivarium, { category: data.category }) ||
      redirectToRoutine({ request, response }, vivarium) ||
      redirectToPopulation({ request, response }, vivarium)
    ) {
      return
    }
    return response.redirect().withQs(false).toRoute('vivariums.show', { id: vivarium.id })
  }

  /**
   * Saves the edited entry, then goes back to the activity, with the
   * same tab, filters and date, or to the same page of the inhabitant it was edited
   * from ("from=inhabitant").
   */
  async update({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const entry = await this.findEntryOrFail(vivarium, params.entryId)
    const data = await request.validateUsing(logEntryValidator, {
      meta: this.validationMeta(auth.getUserOrFail().timezone, vivarium, entry),
    })

    /**
     * The form always sends the "Completes" field: "None" removes the
     * link (docs/features/15-routine.md).
     */
    await this.logEntryService.update(vivarium, entry, {
      ...data,
      recurringTaskId: data.recurringTaskId ?? null,
    })

    session.notify('success', i18n.t('log.entry.updated'))
    if (redirectToInhabitant({ request, response }, vivarium, pageQs(request.qs()))) {
      return
    }
    return redirectToActivity({ request, response }, vivarium)
  }

  /**
   * Deletes the entry, then goes back to the activity, with the same
   * tab, filters and date, or to the page of the inhabitant it was deleted from
   * ("from=inhabitant"): the last page when that one no longer exists.
   */
  async destroy({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const entry = await this.findEntryOrFail(vivarium, params.entryId)

    await this.logEntryService.destroy(vivarium, entry)

    session.notify('success', i18n.t('log.entry.deleted'))
    if (redirectToInhabitant({ request, response }, vivarium, pageQs(request.qs()))) {
      return
    }
    return redirectToActivity({ request, response }, vivarium)
  }

  /**
   * The entry of the vivarium of the URL, or a 404: also for the entry
   * of another vivarium.
   */
  private async findEntryOrFail(vivarium: Vivarium, id: string) {
    const entry = await this.logEntryService.find(vivarium, id)
    if (!entry) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }
    return entry
  }

  private validationMeta(timezone: string, vivarium: Vivarium, entry?: LogEntry) {
    return {
      timezone,
      kind: vivarium.kind,
      startedOn: vivarium.startedOn.toISODate()!,
      editedOccurredAt: entry?.occurredAt ?? null,
      editedEntry: entry && { category: entry.category, inhabitantId: entry.inhabitantId },
    }
  }
}
