import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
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
import InhabitantDeleted from '#events/inhabitant_deleted'
import PopulationException from '#exceptions/population_exception'
import { PLANNED_MOVEMENTS } from '#catalog/log_categories'
import { InhabitantService } from '#services/inhabitant_service'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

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
    inhabitantId: data.inhabitantId ?? null,
    movement: data.movement ?? null,
    quantity: data.quantity ?? null,
    comment: data.comment ?? null,
    instructions: data.instructions ?? null,
  }
}

/**
 * Whether a movement is an arrival or a birth, the only ones planned for
 * a planned inhabitant (docs/features/18-planned-inhabitants.md).
 */
function isArrival(movement: string | null | undefined) {
  return (PLANNED_MOVEMENTS as readonly (string | null | undefined)[]).includes(movement)
}

/**
 * Whether dropping a planned entry would delete the card of its
 * inhabitant (docs/features/18-planned-inhabitants.md, "Renoncer"): an
 * arrival or a birth planned of an inhabitant without entry that nothing
 * else designates. A column of the query of the planned entries, without
 * a query per planned entry.
 */
const DROP_DELETES_INHABITANT = `(planned_entries.inhabitant_id is not null
  and planned_entries.movement in ('arrival', 'birth')
  and not exists (select 1 from log_entries
    where log_entries.inhabitant_id = planned_entries.inhabitant_id)
  and not exists (select 1 from recurring_tasks
    where recurring_tasks.inhabitant_id = planned_entries.inhabitant_id)
  and not exists (select 1 from planned_entries as others
    where others.inhabitant_id = planned_entries.inhabitant_id
      and others.id <> planned_entries.id)) as drop_deletes_inhabitant`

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
 * (docs/features/16-live-updates.md). The inhabitant of a template is
 * read under a lock that keeps it from being deleted meanwhile
 * (docs/features/17-population.md).
 */
@inject()
export class RoutineService {
  constructor(protected inhabitantService: InhabitantService) {}

  /**
   * The recurring tasks of the vivariums, each with the instant of its
   * last linked entry ("$extras.lastDoneAt", null without any), and the
   * inhabitant of its template, in two queries whatever their number
   * (docs/data-model.md).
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
      .preload('inhabitant')
      .orderBy('recurring_tasks.id', 'asc')
  }

  /**
   * The planned entries of the vivariums, those dated up to a local date
   * included when given (the dated ones only), all of them otherwise,
   * with the inhabitant of their template and whether dropping them
   * would delete its card.
   */
  plannedEntries(vivariumIds: string[], options: { until?: string } = {}) {
    return PlannedEntry.query()
      .select('planned_entries.*', db.raw(DROP_DELETES_INHABITANT))
      .whereIn('vivarium_id', vivariumIds)
      .preload('inhabitant')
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
    return PlannedEntry.query()
      .where('vivarium_id', vivarium.id)
      .where('id', id)
      .preload('inhabitant')
      .first()
  }

  async createRecurringTask(vivarium: Vivarium, data: RecurringTaskData) {
    const task = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      await this.lockInhabitant(trx, vivarium, data, 'task')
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
      await this.lockInhabitant(
        trx,
        vivarium,
        data,
        data.inhabitantId !== locked.inhabitantId ? 'task' : undefined
      )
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
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const deleted = await RecurringTask.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .where('id', task.id)
        .delete()
      if (Number(deleted[0]) === 0) {
        throw new lucidErrors.E_ROW_NOT_FOUND()
      }
    })
    await RecurringTaskDeleted.dispatch(vivarium)
  }

  async createPlannedEntry(vivarium: Vivarium, data: PlannedEntryData) {
    const entry = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      await this.lockInhabitant(trx, vivarium, data, 'planned')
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
   * columns the new one does not have are emptied. The arrival or birth
   * planned of a planned inhabitant keeps its category, its inhabitant,
   * and an arrival or a birth (docs/features/18-planned-inhabitants.md,
   * "Modifier la prévision d'un habitant prévu").
   *
   * @throws E_ROW_NOT_FOUND when it no longer exists, completed or
   * dropped meanwhile
   * @throws PopulationException for a change refused by the population
   */
  async updatePlannedEntry(vivarium: Vivarium, entry: PlannedEntry, data: PlannedEntryData) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const locked = await PlannedEntry.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .where('id', entry.id)
        .forUpdate()
        .firstOrFail()
      await this.keepPlannedInhabitant(trx, vivarium, locked, data)
      await this.lockInhabitant(
        trx,
        vivarium,
        data,
        data.inhabitantId !== locked.inhabitantId ? 'planned' : undefined
      )
      await locked
        .merge({ ...templateAttributes(data), dueOn: data.dueOn ? dateColumn(data.dueOn) : null })
        .save()
    })
    await PlannedEntryUpdated.dispatch(vivarium)
  }

  /**
   * Drops a planned entry: it is deleted, nothing is created. Dropping
   * the arrival or birth planned of an inhabitant without entry that
   * nothing else designates deletes its card in the same transaction
   * (docs/features/18-planned-inhabitants.md, "Renoncer"): the vivarium
   * is locked shared, then the planned entry, then the inhabitant.
   * Whether the card was deleted.
   *
   * @throws E_ROW_NOT_FOUND when it was already completed or dropped
   */
  async dropPlannedEntry(vivarium: Vivarium, entry: PlannedEntry) {
    const inhabitantDeleted = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const locked = await PlannedEntry.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .where('id', entry.id)
        .forUpdate()
        .firstOrFail()
      await locked.delete()
      return locked.inhabitantId && isArrival(locked.movement)
        ? this.inhabitantService.deleteIfAbandoned(trx, vivarium, locked.inhabitantId)
        : false
    })
    await PlannedEntryDropped.dispatch(vivarium)
    if (inhabitantDeleted) {
      await InhabitantDeleted.dispatch(vivarium)
    }
    return { inhabitantDeleted }
  }

  /**
   * The inhabitant of a template, an inhabitant of the vivarium, current,
   * planned or former, locked against its deletion after the vivarium and
   * the template; no birth for flora. When it is chosen or changed, a
   * planned inhabitant is designated only by its arrival or its birth
   * planned (docs/features/18-planned-inhabitants.md, "Ce qui le
   * désigne"): never by a recurring task ("task"), and only by a planned
   * entry ("planned") of one of these movements.
   *
   * @throws PopulationException when it is not one of the vivarium, or no
   * longer exists, for the birth of a plant, or for a planned inhabitant
   * it cannot designate
   */
  private async lockInhabitant(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    data: Pick<Partial<Template>, 'inhabitantId' | 'movement'>,
    chosen?: 'task' | 'planned'
  ) {
    if (!data.inhabitantId) {
      return
    }
    const inhabitant = await this.inhabitantService.lockFor(
      trx,
      vivarium,
      data.inhabitantId,
      'keyShare'
    )
    if (data.movement === 'birth' && inhabitant.kind === 'flora') {
      throw new PopulationException('movement', 'E_INHABITANT_BIRTH_FLORA')
    }
    if (
      chosen &&
      (chosen === 'task' || !isArrival(data.movement)) &&
      (await this.inhabitantService.isPlannedIn(trx, inhabitant.id))
    ) {
      throw new PopulationException('inhabitantId', 'E_INHABITANT_NOT_ARRIVED_PLAN')
    }
  }

  /**
   * Refuses the edit of the arrival or birth planned of a planned
   * inhabitant that changes its category, its inhabitant, or makes it
   * another movement or none, after locking the inhabitant.
   *
   * @throws PopulationException on the field changed
   */
  private async keepPlannedInhabitant(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    locked: PlannedEntry,
    data: PlannedEntryData
  ) {
    if (!locked.inhabitantId || !isArrival(locked.movement)) {
      return
    }
    await this.inhabitantService.lockFor(trx, vivarium, locked.inhabitantId, 'keyShare')
    if (!(await this.inhabitantService.isPlannedIn(trx, locked.inhabitantId))) {
      return
    }
    if (data.category !== locked.category) {
      throw new PopulationException('category', 'E_PLANNED_INHABITANT_FIXED')
    }
    if (data.inhabitantId !== locked.inhabitantId) {
      throw new PopulationException('inhabitantId', 'E_PLANNED_INHABITANT_FIXED')
    }
    if (!isArrival(data.movement)) {
      throw new PopulationException('movement', 'E_INHABITANT_NOT_ARRIVED_PLAN')
    }
  }
}
