import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { RoutineService } from '#services/routine_service'
import { redirectFromWindow } from '#helpers/window_return'
import { recurringTaskValidator } from '#validators/recurring_task'

/**
 * Recurring tasks of the routine of a vivarium
 * (docs/features/15-routine.md): created, edited and deleted by its owner
 * and its members from the "To do" page or the global agenda, never on
 * an archived vivarium. Completing one is creating a log entry.
 */
@inject()
export default class RecurringTasksController {
  constructor(protected routineService: RoutineService) {}

  async store({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const data = await request.validateUsing(recurringTaskValidator, {
      meta: { timezone: auth.getUserOrFail().timezone, kind: vivarium.kind },
    })

    await this.routineService.createRecurringTask(vivarium, data)

    session.notify('success', i18n.t('routine.notifications.task_created'))
    return redirectFromWindow({ request, response }, vivarium, { otherwise: 'todo' })
  }

  /**
   * Saves the edited task. Its dates sent back unchanged are not checked
   * again; its category cannot change.
   */
  async update({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const task = await this.findTaskOrFail(vivarium, params.taskId)
    const data = await request.validateUsing(recurringTaskValidator, {
      meta: {
        timezone: auth.getUserOrFail().timezone,
        kind: vivarium.kind,
        edited: { category: task.category, ...task.period },
      },
    })

    await this.routineService.updateRecurringTask(vivarium, task, data)

    session.notify('success', i18n.t('routine.notifications.task_updated'))
    return redirectFromWindow({ request, response }, vivarium, { otherwise: 'todo' })
  }

  /**
   * Deletes the task: its entries stay in the log, without link.
   */
  async destroy({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const task = await this.findTaskOrFail(vivarium, params.taskId)

    await this.routineService.destroyRecurringTask(vivarium, task)

    session.notify('success', i18n.t('routine.notifications.task_deleted'))
    return redirectFromWindow({ request, response }, vivarium, { otherwise: 'todo' })
  }

  /**
   * The task of the vivarium of the URL, or a 404: also for the task of
   * another vivarium.
   */
  private async findTaskOrFail(vivarium: Vivarium, id: string) {
    const task = await this.routineService.findRecurringTask(vivarium, id)
    if (!task) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }
    return task
  }
}
