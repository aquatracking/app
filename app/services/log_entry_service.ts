import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import type { LogEntryData } from '#validators/log_entry'
import RecurringTask from '#models/recurring_task'
import PlannedEntry from '#models/planned_entry'
import RoutineLinkException from '#exceptions/routine_link_exception'
import LogEntryRecorded from '#events/log_entry_recorded'
import LogEntryCorrected from '#events/log_entry_corrected'
import LogEntryDeleted from '#events/log_entry_deleted'
import PopulationException from '#exceptions/population_exception'
import { PhotoService } from '#services/photo_service'
import { InhabitantService } from '#services/inhabitant_service'
import { visibleVivariumIds } from '#helpers/visible_vivariums'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import {
  PLANNED_MOVEMENTS,
  logCategoriesFor,
  type DoseUnit,
  type LogCategory,
} from '#catalog/log_categories'

/**
 * Days with at least one entry per page of the log.
 */
const DAYS_PER_PAGE = 20

/**
 * Suggestions of products or of tasks at most.
 */
const MAX_SUGGESTIONS = 100

/**
 * A product already entered, as the form suggests it: its name, and the
 * dose and unit it pre-fills (docs/features/13-log.md).
 */
export interface ProductSuggestion {
  name: string
  dose: number | null
  doseUnit: DoseUnit | null
}

/**
 * A page of the log: its entries, from the most recent, with their
 * author preloaded, and the pages counted in days.
 */
export interface LogPage {
  entries: LogEntry[]
  currentPage: number
  lastPage: number
  totalDays: number
}

/**
 * Operations on the log of a vivarium, callable outside HTTP
 * (docs/features/13-log.md, ADR 0011). The caller authorizes with
 * VivariumPolicy (an archived vivarium has no log change; each change
 * checks it again under lock, against a concurrent archiving) and
 * validates the data with "logEntryValidator".
 *
 * An entry of the "inhabitants" category is written under the lock of
 * its inhabitant, then the rules of its number are checked on all its
 * entries (docs/features/17-population.md, ADR 0015).
 */
@inject()
export class LogEntryService {
  constructor(
    protected inhabitantService: InhabitantService,
    protected photoService: PhotoService
  ) {}

  /**
   * A page of the log: the 20 most recent local days of the time zone
   * that have an entry, after those of the previous pages, with all their
   * entries, by instant then id, both descending. A day is never split
   * between two pages. Filtered by category, the days that have an entry
   * of it; a category that is unknown or does not apply to the vivarium
   * lists nothing. Optionally limited to entries from "from" included to
   * "to" excluded, starts of local days (the assistants). An
   * "inhabitants" entry comes with its inhabitant and the number after
   * it, and each entry with its photos. A constant number of queries.
   */
  async list(
    vivarium: Vivarium,
    options: {
      timezone: string
      page: number
      category?: string | null
      from?: DateTime
      to?: DateTime
    }
  ): Promise<LogPage> {
    const { timezone, page } = options
    const category = options.category ?? null
    const empty = { entries: [], currentPage: page, lastPage: 1, totalDays: 0 }
    if (category !== null && !this.isCategoryOf(vivarium, category)) {
      return empty
    }

    const filtered = () =>
      db
        .from('log_entries')
        .where('vivarium_id', vivarium.id)
        .if(category, (query) => query.where('category', category!))
        .if(options.from, (query) => query.where('occurred_at', '>=', options.from!.toISO()!))
        .if(options.to, (query) => query.where('occurred_at', '<', options.to!.toISO()!))
    /**
     * The local days that have an entry: grouped by the name of the
     * column, as the time zone is a binding.
     */
    const localDays = () =>
      filtered()
        .select(db.raw(`to_char(occurred_at at time zone ?, 'YYYY-MM-DD') as day`, [timezone]))
        .groupBy('day')

    const [{ total }] = await db.from(localDays().as('days')).count('* as total')
    const totalDays = Number(total)
    const lastPage = Math.max(1, Math.ceil(totalDays / DAYS_PER_PAGE))
    if (totalDays === 0 || page > lastPage) {
      return { ...empty, lastPage, totalDays }
    }

    const days: { day: string }[] = await localDays()
      .orderBy('day', 'desc')
      .offset((page - 1) * DAYS_PER_PAGE)
      .limit(DAYS_PER_PAGE)
    /**
     * Entries deleted since the days were counted: the page is past the
     * last one, which is then the one before at most.
     */
    if (days.length === 0) {
      return { ...empty, lastPage: Math.max(1, page - 1), totalDays }
    }

    /**
     * The next day is added in the zone, before its start is taken: a
     * local day lasts 23 to 25 hours, and may not start at midnight.
     */
    const local = (date: string) => DateTime.fromISO(date, { zone: timezone })
    const from = local(days.at(-1)!.day).startOf('day')
    const to = local(days[0].day).plus({ days: 1 }).startOf('day')
    const entries = await LogEntry.query()
      .where('vivarium_id', vivarium.id)
      .if(category, (query) => query.where('category', category!))
      .where('occurred_at', '>=', from.toUTC().toISO()!)
      .where('occurred_at', '<', to.toUTC().toISO()!)
      .orderBy('occurred_at', 'desc')
      .orderBy('id', 'desc')
      .preload('author')
      .preload('inhabitant')
      .preload('photos')
    await this.inhabitantService.addCounts(entries)

    return { entries, currentPage: page, lastPage, totalDays }
  }

  /**
   * The entry of the vivarium with this id, with its author, null when
   * it has none: the entry of another vivarium is not found.
   */
  find(vivarium: Vivarium, id: string) {
    return LogEntry.query()
      .where('vivarium_id', vivarium.id)
      .where('id', id)
      .preload('author')
      .first()
  }

  /**
   * Loads the inhabitant of an "inhabitants" entry and the number after
   * it, as the log lists it.
   */
  async withInhabitant(entry: LogEntry) {
    if (entry.inhabitantId) {
      await entry.load('inhabitant')
      await this.inhabitantService.addCounts([entry])
    }
  }

  /**
   * Creates an entry at its instant truncated to the minute, with the
   * user as its author. Nothing is unique: two entries may share an
   * instant and a category.
   *
   * Linked to the recurring task it completes, or completing a planned
   * entry, which is deleted in the same transaction
   * (docs/features/15-routine.md): both are read under lock, after the
   * vivarium. An arrival fewer than its planned arrival with a quantity
   * leaves the difference planned instead, computed on the quantity read
   * under lock (docs/features/18-planned-inhabitants.md, "Arrivée
   * partielle"): the quantity still planned, null otherwise.
   *
   * A planned inhabitant only arrives or is born.
   *
   * @throws RoutineLinkException when the task or the planned entry is
   * not of the vivarium, not of the category of the entry, or no longer
   * exists, or designates another inhabitant: nothing is created
   * @throws PopulationException when the inhabitant is not one of the
   * vivarium, has not arrived yet, or the entry breaks a rule of its
   * number
   */
  async create(vivarium: Vivarium, author: User, data: LogEntryData) {
    const created = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const task = data.recurringTaskId
        ? await this.lockedTemplate(trx, RecurringTask, vivarium, data, data.recurringTaskId)
        : null
      const planned = data.plannedEntryId
        ? await this.lockedTemplate(trx, PlannedEntry, vivarium, data, data.plannedEntryId)
        : null
      const template = task ?? planned
      if (template?.inhabitantId && template.inhabitantId !== data.inhabitantId) {
        throw new RoutineLinkException(
          task ? 'recurringTaskId' : 'plannedEntryId',
          'E_ROUTINE_INHABITANT'
        )
      }
      await this.lockInhabitant(trx, vivarium, data)
      if (
        data.inhabitantId &&
        !(PLANNED_MOVEMENTS as readonly (string | undefined)[]).includes(data.movement) &&
        (await this.inhabitantService.isPlannedIn(trx, data.inhabitantId))
      ) {
        throw new PopulationException('movement', 'E_INHABITANT_NOT_ARRIVED')
      }
      const entry = await LogEntry.create(
        {
          vivariumId: vivarium.id,
          authorId: author.id,
          ...this.attributes(data),
          recurringTaskId: task?.id ?? null,
        },
        { client: trx }
      )
      if (entry.inhabitantId) {
        await this.inhabitantService.checkNumber(trx, entry.inhabitantId, entry)
      }
      const remainingPlanned = planned ? await this.complete(planned, entry) : null
      return { entry, remainingPlanned }
    })
    await LogEntryRecorded.dispatch(vivarium)
    return created
  }

  /**
   * Completes a planned entry locked by an entry: deleted, or, for an
   * arrival fewer than its planned arrival with a quantity, left with the
   * difference. The quantity still planned, null when deleted.
   */
  private async complete(planned: PlannedEntry, entry: LogEntry) {
    const remaining =
      planned.movement === 'arrival' &&
      planned.quantity !== null &&
      entry.movement === 'arrival' &&
      entry.quantity !== null
        ? planned.quantity - entry.quantity
        : 0
    if (remaining <= 0) {
      await planned.delete()
      return null
    }
    await planned.merge({ quantity: remaining }).save()
    return remaining
  }

  /**
   * Saves the edited form of an entry: its category may change, and the
   * columns the new one does not have are emptied. Its author is kept.
   * The recurring task it completes is replaced when "recurringTaskId" is
   * given, null removing the link; undefined keeps it, unless the
   * category changes, which removes it (docs/features/15-routine.md).
   * When its instant changes, its photos take its day in the time zone of
   * the user who changes it (docs/features/23-log-photos.md).
   *
   * @throws E_ROW_NOT_FOUND when the entry no longer exists, deleted
   * since it was read: it is not created again
   * @throws RoutineLinkException when the given task is not one of the
   * vivarium in the category, or no longer exists
   * @throws PopulationException when the entry breaks a rule of the
   * number of its inhabitant, which does not change
   */
  async update(
    vivarium: Vivarium,
    entry: LogEntry,
    data: Omit<LogEntryData, 'recurringTaskId'> & { recurringTaskId?: string | null },
    timezone: string
  ) {
    const updated = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      /**
       * The task is locked before the entry, in the order of its deletion,
       * which locks the task then sets the link of its entries to null:
       * otherwise each would wait for the other.
       */
      const linked =
        data.recurringTaskId === undefined
          ? undefined
          : await this.linkedTask(trx, vivarium, data, data.recurringTaskId)
      if (linked === undefined && entry.recurringTaskId) {
        await RecurringTask.query({ client: trx }).where('id', entry.recurringTaskId).forShare()
      }
      await this.lockInhabitant(trx, vivarium, data)
      const locked = await LogEntry.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .where('id', entry.id)
        .forUpdate()
        .firstOrFail()
      const recurringTaskId =
        linked !== undefined
          ? linked
          : locked.category === data.category
            ? locked.recurringTaskId
            : null
      const previousInstant = locked.occurredAt.toMillis()
      await locked.merge({ ...this.attributes(data), recurringTaskId }).save()
      if (locked.inhabitantId) {
        await this.inhabitantService.checkNumber(trx, locked.inhabitantId, locked)
      }
      if (locked.occurredAt.toMillis() !== previousInstant) {
        await this.photoService.moveTo(trx, locked, timezone)
      }
      return locked
    })
    await LogEntryCorrected.dispatch(vivarium)
    return updated
  }

  /**
   * The inhabitant of an "inhabitants" entry, locked after the vivarium
   * and the recurring task or the planned entry, before the entry
   * (docs/data-model.md, "inhabitants"), and what its movement and its
   * quantity owe to it: no birth for flora, and a quantity for a birth or
   * a death of a counted inhabitant.
   */
  private async lockInhabitant(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    data: Pick<LogEntryData, 'inhabitantId' | 'movement' | 'quantity'>
  ) {
    if (!data.inhabitantId) {
      return
    }
    const inhabitant = await this.inhabitantService.lockFor(
      trx,
      vivarium,
      data.inhabitantId,
      'noKeyUpdate'
    )
    if (data.movement === 'birth' && inhabitant.kind === 'flora') {
      throw new PopulationException('movement', 'E_INHABITANT_BIRTH_FLORA')
    }
    if (
      inhabitant.counted &&
      (data.quantity === undefined || data.quantity === null) &&
      (data.movement === 'birth' || data.movement === 'death')
    ) {
      throw new PopulationException('quantity', 'E_INHABITANT_QUANTITY_REQUIRED')
    }
  }

  /**
   * The id of the recurring task an entry is linked to, read under a
   * shared lock: a concurrent deletion waits for the entry, or the entry
   * is refused. Null without a task.
   */
  private async linkedTask(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    data: Pick<LogEntryData, 'category'>,
    id: string | null | undefined
  ) {
    if (!id) {
      return null
    }
    const task = await this.lockedTemplate(trx, RecurringTask, vivarium, data, id)
    return task.id
  }

  /**
   * The recurring task or the planned entry of the vivarium with this id,
   * read under lock (shared for a task, which stays; for update for a
   * planned entry, which is deleted), in the category of the entry.
   */
  private async lockedTemplate<Model extends typeof RecurringTask | typeof PlannedEntry>(
    trx: TransactionClientContract,
    model: Model,
    vivarium: Vivarium,
    data: Pick<LogEntryData, 'category'>,
    id: string
  ): Promise<InstanceType<Model>> {
    const field = model === RecurringTask ? 'recurringTaskId' : 'plannedEntryId'
    const query = model.query({ client: trx }).where('vivarium_id', vivarium.id).where('id', id)
    const template = await (
      field === 'recurringTaskId' ? query.forShare() : query.forUpdate()
    ).first()
    if (!template) {
      throw new RoutineLinkException(
        field,
        field === 'recurringTaskId' ? 'E_RECURRING_TASK_NOT_FOUND' : 'E_PLANNED_ENTRY_NOT_FOUND'
      )
    }
    if (template.category !== data.category) {
      throw new RoutineLinkException(field, 'E_ROUTINE_CATEGORY')
    }
    return template as InstanceType<Model>
  }

  /**
   * Deletes the entry, with its photos that are not in the gallery; the
   * others stay there, detached (docs/features/23-log-photos.md). The
   * entry is locked before its photos, so that none is added meanwhile.
   * The files are deleted last: a failure leaves orphan files, never a
   * photo without its image.
   *
   * @throws E_ROW_NOT_FOUND when it was already deleted
   * @throws PopulationException, as a notification, when the entries of
   * its inhabitant would break a rule of its number without it
   */
  async destroy(vivarium: Vivarium, entry: LogEntry) {
    const deletedPhotos = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      if (entry.inhabitantId) {
        await this.inhabitantService.lockFor(trx, vivarium, entry.inhabitantId, 'noKeyUpdate')
      }
      const locked = await LogEntry.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .where('id', entry.id)
        .forUpdate()
        .firstOrFail()
      const photos = await this.photoService.deleteHiddenOf(trx, locked)
      await locked.delete()
      if (entry.inhabitantId) {
        await this.inhabitantService.checkNumber(trx, entry.inhabitantId, 'deletion')
      }
      return photos
    })
    await LogEntryDeleted.dispatch(vivarium)
    await Promise.all(deletedPhotos.map((photo) => this.photoService.deleteFiles(photo)))
  }

  /**
   * Instant of the oldest entry of the vivarium, null without any: the
   * set-up date may not follow it.
   */
  async firstOccurredAt(vivarium: Vivarium) {
    const row = await db
      .from('log_entries')
      .where('vivarium_id', vivarium.id)
      .min('occurred_at as first')
      .first()
    return row?.first ? DateTime.fromJSDate(row.first).toUTC() : null
  }

  /**
   * Products already entered on the vivariums the user sees (owned or
   * shared with them, archived included), 100 at most, from the most
   * recently used. Two names that differ only by case are one product,
   * named as in its most recent entry. Each with the dose and unit of its
   * most recent entry that has a dose on this vivarium; failing that, the
   * unit alone of the one on another visible vivarium, as the dose
   * depends on the volume. Two queries.
   */
  async productSuggestions(user: User, vivarium: Vivarium): Promise<ProductSuggestion[]> {
    const products = await this.suggestedNames(user, 'product', 'product_name')
    if (products.length === 0) {
      return []
    }
    const visible = visibleVivariumIds(user)
    const { rows } = await db.rawQuery<{
      rows: { key: string; here: boolean; dose: string; dose_unit: DoseUnit }[]
    }>(
      `select distinct on (key, here) key, here, dose, dose_unit
        from (
          select lower(product_name) as key, vivarium_id = :vivariumId as here,
            dose, dose_unit, occurred_at, id
          from log_entries
          where category = 'product' and dose is not null
            and vivarium_id in (${visible.sql})
            and lower(product_name) = any(cast(:keys as text[]))
        ) dosed
        order by key, here, occurred_at desc, id desc`,
      {
        ...visible.bindings,
        vivariumId: vivarium.id,
        keys: products.map(({ key }) => key),
      }
    )

    return products.map(({ name, key }) => {
      const dosed = rows.filter((row) => row.key === key)
      const here = dosed.find((row) => row.here)
      const elsewhere = dosed.find((row) => !row.here)
      return {
        name,
        dose: here ? Number(here.dose) : null,
        doseUnit: here?.dose_unit ?? elsewhere?.dose_unit ?? null,
      }
    })
  }

  /**
   * Tasks already entered in the maintenance entries of the vivariums the
   * user sees, with the rules of the products: 100 at most, from the most
   * recently used, case ignored.
   */
  async taskSuggestions(user: User) {
    const tasks = await this.suggestedNames(user, 'maintenance', 'task')
    return tasks.map(({ name }) => name)
  }

  /**
   * Whether a category is one of the kind of the vivarium.
   */
  private isCategoryOf(vivarium: Vivarium, category: string): category is LogCategory {
    return logCategoriesFor(vivarium.kind).some(({ code }) => code === category)
  }

  /**
   * Columns of an entry from its validated form. The validator refuses a
   * filled field of another category: the columns the category does not
   * have are empty.
   */
  private attributes(data: Omit<LogEntryData, 'recurringTaskId' | 'plannedEntryId'>) {
    return {
      category: data.category,
      occurredAt: data.occurredAt.startOf('minute'),
      volumeLiters: data.volumeLiters ?? null,
      productName: data.productName ?? null,
      dose: data.dose ?? null,
      doseUnit: data.doseUnit ?? null,
      task: data.task ?? null,
      inhabitantId: data.inhabitantId ?? null,
      movement: data.movement ?? null,
      quantity: data.quantity ?? null,
      comment: data.comment ?? null,
    }
  }

  /**
   * The distinct values of a text column of the entries of a category on
   * the visible vivariums, case ignored, each as in its most recent entry
   * (by instant, then id), from the most recently used, with the
   * lowercase the database groups them by ("key").
   */
  private async suggestedNames(
    user: User,
    category: LogCategory,
    column: 'product_name' | 'task'
  ): Promise<{ name: string; key: string }[]> {
    const visible = visibleVivariumIds(user)
    const { rows } = await db.rawQuery<{ rows: { name: string; key: string }[] }>(
      `select name, key from (
          select distinct on (lower(${column}))
            ${column} as name, lower(${column}) as key, occurred_at, id
          from log_entries
          where category = :category and vivarium_id in (${visible.sql})
          order by lower(${column}), occurred_at desc, id desc
        ) latest
        order by occurred_at desc, id desc
        limit :limit`,
      { ...visible.bindings, category, limit: MAX_SUGGESTIONS }
    )
    return rows
  }
}
