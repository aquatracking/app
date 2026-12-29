import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import { redirectFromWindow } from '#helpers/window_return'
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
   * Saves a new entry, then goes back to the page the window was opened
   * on ("from"), the dashboard by default.
   */
  async store({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const user = auth.getUserOrFail()
    const data = await request.validateUsing(logEntryValidator, {
      meta: this.validationMeta(user.timezone, vivarium),
    })

    const { entry, remainingPlanned } = await this.logEntryService.create(vivarium, user, data)

    session.flash('logEntryId', entry.id)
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
    return redirectFromWindow({ request, response }, vivarium, {
      otherwise: 'dashboard',
      created: { category: data.category },
    })
  }

  /**
   * Saves the edited entry, then goes back to the page it was edited
   * from ("from"), by default the activity, with the same tab, filters
   * and date.
   */
  async update({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const user = auth.getUserOrFail()
    const entry = await this.findEntryOrFail(vivarium, params.entryId)
    const data = await request.validateUsing(logEntryValidator, {
      meta: this.validationMeta(user.timezone, vivarium, entry),
    })

    /**
     * The form always sends the "Completes" field: "None" removes the
     * link (docs/features/15-routine.md).
     */
    await this.logEntryService.update(
      vivarium,
      entry,
      { ...data, recurringTaskId: data.recurringTaskId ?? null },
      user.timezone
    )

    session.flash('logEntryId', entry.id)
    session.notify('success', i18n.t('log.entry.updated'))
    return redirectFromWindow({ request, response }, vivarium, { otherwise: 'activity' })
  }

  /**
   * Deletes the entry, then goes back as after an edition: to the last
   * page of the entries of an inhabitant when the one it was deleted from
   * no longer exists.
   */
  async destroy({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const entry = await this.findEntryOrFail(vivarium, params.entryId)

    await this.logEntryService.destroy(vivarium, entry)

    session.notify('success', i18n.t('log.entry.deleted'))
    return redirectFromWindow({ request, response }, vivarium, { otherwise: 'activity' })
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
