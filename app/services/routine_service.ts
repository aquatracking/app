import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type Vivarium from '#models/vivarium'
import RecurringTask from '#models/recurring_task'
import PlannedEntry from '#models/planned_entry'
import type { Template } from '#helpers/routine_labels'
import type { RecurringTaskData } from '#validators/recurring_task'
import type { PlannedEntryData } from '#validators/planned_entry'
import RecurringTaskCreated from '#events/recurring_task_created'
import RecurringTaskUpdated from '#events/recurring_task_updated'
import RecurringTaskDeleted from '#events/recurring_task_deleted'
import PlannedEntryCreated from '#events/planned_entry_created'
import PlannedEntryUpdated from '#events/planned_entry_updated'
import PlannedEntryDropped from '#events/planned_entry_dropped'

/**
 * A local date ("YYYY-MM-DD") as the value of a "date" column.
 */
function dateColumn(date: string) {
  return DateTime.fromISO(date, { zone: 'utc' })
}

/**
 * The columns of the template of a recurring task or a planned entry,
 * and of its instructions, from its validated form. The validator
 * refuses a filled field of another category: the columns the category
 * does not have are empty.
 */
function templateAttributes(
  data: Partial<Template> & Pick<Template, 'category'> & { instructions?: string }
) {
  return {
    category: data.category,
    volumeLiters: data.volumeLiters ?? null,
    productName: data.productName ?? null,
    dose: data.dose ?? null,
    doseUnit: data.doseUnit ?? null,
    task: data.task ?? null,
    comment: data.comment ?? null,
    instructions: data.instructions ?? null,
  }
}

/**
 * The columns of the recurrence of a recurring task, from its validated
 * form: the days of the week sorted, each once.
 */
function recurrenceAttributes(data: RecurringTaskData) {
  const weekdays = data.weekdays ? [...new Set(data.weekdays)].sort((a, b) => a - b) : null
  return {
    frequency: data.frequency,
    interval: data.interval,
    weekdays: data.frequency === 'day' || data.monthDay !== undefined ? null : weekdays,
    monthDay: data.monthDay ?? null,
    monthWeek: data.monthWeek ?? null,
    startsOn: dateColumn(data.startsOn),
    endsOn: data.endsOn ? dateColumn(data.endsOn) : null,
  }
}

/**
 * Operations on the routine and the planned entries of a vivarium,
 * callable outside HTTP (docs/features/15-routine.md, ADR 0013). The
 * caller authorizes with VivariumPolicy ("record") and validates the data
 * with "recurringTaskValidator" or "plannedEntryValidator". Each change
 * checks again under lock that the vivarium is not archived, against a
 * concurrent archiving, and emits its event once committed
 * (docs/features/16-live-updates.md).
 */
export class RoutineService {
  /**
   * The recurring tasks of the vivariums, each with the instant of its
   * last linked entry ("$extras.lastDoneAt", null without any), in one
   * query whatever their number (docs/data-model.md).
   */
  recurringTasks(vivariumIds: string[]) {
    return RecurringTask.query()
      .whereIn('recurring_tasks.vivarium_id', vivariumIds)
      .joinRaw(
        `left join lateral (
          select occurred_at from log_entries
          where recurring_task_id = recurring_tasks.id
          order by occurred_at desc
          limit 1
        ) as last on true`
      )
      .select('recurring_tasks.*', 'last.occurred_at as lastDoneAt')
      .orderBy('recurring_tasks.id', 'asc')
  }

  /**
   * The planned entries of the vivariums, those dated up to a local date
   * included when given (the dated ones only), all of them otherwise.
   */
  plannedEntries(vivariumIds: string[], options: { until?: string } = {}) {
    return PlannedEntry.query()
      .whereIn('vivarium_id', vivariumIds)
      .if(options.until, (query) => query.where('due_on', '<=', options.until!))
      .orderBy('id', 'asc')
  }

  /**
   * The recurring task of the vivarium with this id, with the instant of
   * its last linked entry, null when it has none.
   */
  findRecurringTask(vivarium: Vivarium, id: string) {
    return this.recurringTasks([vivarium.id]).where('recurring_tasks.id', id).first()
  }

  findPlannedEntry(vivarium: Vivarium, id: string) {
    return PlannedEntry.query().where('vivarium_id', vivarium.id).where('id', id).first()
  }

  async createRecurringTask(vivarium: Vivarium, data: RecurringTaskData) {
    const task = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      return RecurringTask.create(
        { vivariumId: vivarium.id, ...templateAttributes(data), ...recurrenceAttributes(data) },
        { client: trx }
      )
    })
    await RecurringTaskCreated.dispatch(vivarium)
    return task
  }

  /**
   * Saves the edited template and recurrence of a task. Its category does
   * not change: the validator refuses another one.
   *
   * @throws E_ROW_NOT_FOUND when the task no longer exists
   */
  async updateRecurringTask(vivarium: Vivarium, task: RecurringTask, data: RecurringTaskData) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const locked = await RecurringTask.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .where('id', task.id)
        .forUpdate()
        .firstOrFail()
      await locked
        .merge({
          ...templateAttributes({ ...data, category: locked.category }),
          ...recurrenceAttributes(data),
        })
        .save()
    })
    await RecurringTaskUpdated.dispatch(vivarium)
  }

  /**
   * Deletes a task: its entries are kept, without link.
   *
   * @throws E_ROW_NOT_FOUND when it was already deleted
   */
  async destroyRecurringTask(vivarium: Vivarium, task: RecurringTask) {
    await this.destroy(vivarium, RecurringTask, task.id)
    await RecurringTaskDeleted.dispatch(vivarium)
  }

  async createPlannedEntry(vivarium: Vivarium, data: PlannedEntryData) {
    const entry = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      return PlannedEntry.create(
        {
          vivariumId: vivarium.id,
          ...templateAttributes(data),
          dueOn: data.dueOn ? dateColumn(data.dueOn) : null,
        },
        { client: trx }
      )
    })
    await PlannedEntryCreated.dispatch(vivarium)
    return entry
  }

  /**
   * Saves an edited planned entry: its category may change, and the
   * columns the new one does not have are emptied.
   *
   * @throws E_ROW_NOT_FOUND when it no longer exists, completed or
   * dropped meanwhile
   */
  async updatePlannedEntry(vivarium: Vivarium, entry: PlannedEntry, data: PlannedEntryData) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const locked = await PlannedEntry.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .where('id', entry.id)
        .forUpdate()
        .firstOrFail()
      await locked
        .merge({ ...templateAttributes(data), dueOn: data.dueOn ? dateColumn(data.dueOn) : null })
        .save()
    })
    await PlannedEntryUpdated.dispatch(vivarium)
  }

  /**
   * Drops a planned entry: it is deleted, nothing is created.
   *
   * @throws E_ROW_NOT_FOUND when it was already completed or dropped
   */
  async dropPlannedEntry(vivarium: Vivarium, entry: PlannedEntry) {
    await this.destroy(vivarium, PlannedEntry, entry.id)
    await PlannedEntryDropped.dispatch(vivarium)
  }

  private async destroy(
    vivarium: Vivarium,
    model: typeof RecurringTask | typeof PlannedEntry,
    id: string
  ) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const deleted = await model
        .query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .where('id', id)
        .delete()
      if (Number(deleted[0]) === 0) {
        throw new lucidErrors.E_ROW_NOT_FOUND()
      }
    })
  }
}
