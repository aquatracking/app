import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { RoutineService } from '#services/routine_service'
import { backToRoutine } from '#helpers/routine_return'
import { plannedEntryValidator } from '#validators/planned_entry'

/**
 * Planned entries of a vivarium (docs/features/15-routine.md): planned,
 * edited and dropped by its owner and its members from the "To do" page
 * or the global agenda, never on an archived vivarium. Completing one is
 * creating a log entry, which deletes it.
 */
@inject()
export default class PlannedEntriesController {
  constructor(protected routineService: RoutineService) {}

  async store({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const data = await request.validateUsing(plannedEntryValidator, {
      meta: { timezone: auth.getUserOrFail().timezone, kind: vivarium.kind },
    })

    await this.routineService.createPlannedEntry(vivarium, data)

    session.notify('success', i18n.t('routine.notifications.planned_created'))
    return backToRoutine({ request, response }, vivarium)
  }

  /**
   * Saves the edited planned entry: an unchanged date is not checked
   * again, an overdue one stays editable.
   */
  async update({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const entry = await this.findEntryOrFail(vivarium, params.plannedEntryId)
    const data = await request.validateUsing(plannedEntryValidator, {
      meta: {
        timezone: auth.getUserOrFail().timezone,
        kind: vivarium.kind,
        editedDueOn: entry.dueDate,
      },
    })

    await this.routineService.updatePlannedEntry(vivarium, entry, data)

    session.notify('success', i18n.t('routine.notifications.planned_updated'))
    return backToRoutine({ request, response }, vivarium)
  }

  /**
   * Drops the planned entry: it is deleted, nothing is created.
   */
  async destroy({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const entry = await this.findEntryOrFail(vivarium, params.plannedEntryId)

    const { inhabitantDeleted } = await this.routineService.dropPlannedEntry(vivarium, entry)

    session.notify('success', i18n.t('routine.notifications.planned_dropped'))
    if (
      inhabitantDeleted &&
      request.input('from') === 'inhabitant' &&
      request.input('inhabitant') === entry.inhabitantId
    ) {
      // The page of the inhabitant no longer exists
      // (docs/features/18-planned-inhabitants.md, "Renoncer").
      return response.redirect().withQs(false).toRoute('inhabitants.index', { id: vivarium.id })
    }
    return backToRoutine({ request, response }, vivarium)
  }

  /**
   * The planned entry of the vivarium of the URL, or a 404: also for one
   * of another vivarium.
   */
  private async findEntryOrFail(vivarium: Vivarium, id: string) {
    const entry = await this.routineService.findPlannedEntry(vivarium, id)
    if (!entry) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }
    return entry
  }
}
