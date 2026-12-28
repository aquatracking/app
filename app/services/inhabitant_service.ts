import { DateTime } from 'luxon'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import Inhabitant from '#models/inhabitant'
import PlannedEntry from '#models/planned_entry'
import db from '@adonisjs/lucid/services/db'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { Movement } from '#catalog/log_categories'
import InhabitantCreated from '#events/inhabitant_created'
import InhabitantUpdated from '#events/inhabitant_updated'
import InhabitantDeleted from '#events/inhabitant_deleted'
import PlannedEntryCreated from '#events/planned_entry_created'
import PopulationException from '#exceptions/population_exception'
import { visibleVivariumIds } from '#helpers/visible_vivariums'
import type { QueryClientContract, TransactionClientContract } from '@adonisjs/lucid/types/database'
import type {
  CreateInhabitantData,
  PlanInhabitantData,
  UpdateInhabitantData,
} from '#validators/inhabitant'

/**
 * Entries per page of an inhabitant.
 */
const ENTRIES_PER_PAGE = 50

/**
 * Suggestions of species at most.
 */
const MAX_SUGGESTIONS = 100

/**
 * Unique index of the displayed names of the inhabitants of a vivarium.
 */
const DISPLAY_NAME_INDEX = 'inhabitants_display_name_unique'

/**
 * A species already entered, as the form suggests it: the scientific name
 * and fauna or flora of the most recent inhabitant of that species
 * (docs/features/17-population.md, "Suggestions d'espèces").
 */
export interface SpeciesSuggestion {
  species: string
  scientificName: string | null
  kind: string
}

/**
 * A point of the curve of the number of an inhabitant: the number after
 * an entry, with its movement and its signed difference with the number
 * before it. The difference is null on the first entry, when it is 0, and
 * for a count of an inhabitant that is not counted.
 */
export interface EvolutionPoint {
  occurredAt: DateTime
  count: number
  movement: Movement
  difference: number | null
}

/**
 * The totals of the entries of an inhabitant
 * (docs/features/19-interface-redesign.md, "Page d'un habitant"), null
 * when they are 0 or meaningless.
 */
export interface InhabitantSummary {
  presentAtStart: number | null
  arrived: number | null
  born: number | null
  died: number | null
  removed: number | null
  censusDifference: number | null
  lastCensusAt: DateTime | null
}

/**
 * What all the entries of an inhabitant say of its number: its last
 * change after the first entry ("difference" null for a count), the
 * points of its curve (empty without curve) and its totals (null without
 * any).
 */
export interface InhabitantHistory {
  lastChange: { occurredAt: DateTime; difference: number | null } | null
  evolution: EvolutionPoint[]
  summary: InhabitantSummary | null
}

/**
 * The number after each entry of the inhabitants matched by a condition
 * on "log_entries" (ADR 0015, docs/data-model.md, "Nombre après chaque
 * entrée"): a running sum in the order of the entries (instant, then id),
 * which starts over at each reset, a count (its quantity) or a removal
 * without quantity (0). The resets up to the entry included make the
 * partition, so that a reset opens its own; an entry without quantity
 * counts for 0. "count_before" is the number after the previous entry,
 * null for the first one. The entries are those of the category
 * "inhabitants" (the ones with an inhabitant), so that a condition on the
 * vivarium uses its index (vivarium_id, category, occurred_at).
 */
function countsSql(condition: string) {
  return `
    with ordered as (
      select id, inhabitant_id, occurred_at, movement, quantity,
        count(*) filter (where movement = 'census' or (movement = 'removal' and quantity is null))
          over (partition by inhabitant_id order by occurred_at, id rows unbounded preceding)
          as resets
      from log_entries
      where category = 'inhabitants' and ${condition}
    ),
    counted as (
      select id, inhabitant_id, occurred_at, movement, quantity,
        sum(case
          when movement = 'census' then quantity
          when movement in ('arrival', 'birth') then coalesce(quantity, 0)
          else -coalesce(quantity, 0)
        end) over (
          partition by inhabitant_id, resets order by occurred_at, id rows unbounded preceding
        ) as count_after
      from ordered
    )
    select id, inhabitant_id, occurred_at, movement, quantity, count_after,
      lag(count_after) over (partition by inhabitant_id order by occurred_at, id) as count_before
    from counted`
}

/**
 * The number of each inhabitant matched (docs/data-model.md, "Nombre des
 * habitants"): after its last entry, the instant of its first entry, and
 * its departure, the first of the entries that end its list with a
 * number of 0 after them.
 */
function summarySql(condition: string) {
  return `
    select inhabitant_id,
      (array_agg(count_after order by occurred_at desc, id desc))[1] as current_count,
      min(occurred_at) as first_at,
      min(occurred_at) filter (where later_max = 0) as departed_at
    from (
      select inhabitant_id, occurred_at, id, count_after,
        max(count_after) over (
          partition by inhabitant_id order by occurred_at desc, id desc rows unbounded preceding
        ) as later_max
      from (${countsSql(condition)}) counts
    ) tails
    group by inhabitant_id`
}

/**
 * Placeholders of a list of bindings.
 */
function placeholders(values: unknown[]) {
  return values.map(() => '?').join(', ')
}

interface CountRow {
  id: string
  inhabitant_id: string
  occurred_at: Date
  movement: Movement
  quantity: number | null
  count_after: string
  count_before: string | null
}

/**
 * The inhabitants of the vivariums and their number, computed from the
 * entries of the log, never stored (docs/features/17-population.md, ADR
 * 0015), callable outside HTTP. The caller authorizes with VivariumPolicy
 * ("record" to change, "update" to delete) and validates the data. Each
 * change checks again under lock that the vivarium is not archived, and
 * emits its event once committed (docs/features/16-live-updates.md).
 */
export class InhabitantService {
  /**
   * The inhabitants of the vivariums with their number
   * ("Inhabitant.currentCount", "firstAt", "departedAt"), in one query
   * whatever their number and that of their entries.
   */
  async list(vivariumIds: string[]) {
    if (vivariumIds.length === 0) {
      return []
    }
    return this.withNumber(`vivarium_id in (${placeholders(vivariumIds)})`, vivariumIds).whereIn(
      'inhabitants.vivarium_id',
      vivariumIds
    )
  }

  /**
   * The inhabitant of the vivarium with this id and its number, null when
   * it has none: that of another vivarium is not found.
   */
  find(vivarium: Vivarium, id: string) {
    return this.withNumber('inhabitant_id = ?', [id])
      .where('inhabitants.vivarium_id', vivarium.id)
      .where('inhabitants.id', id)
      .first()
  }

  /**
   * The current inhabitants by displayed name, the planned ones by
   * displayed name (docs/features/18-planned-inhabitants.md), then the
   * former ones, the most recent departure first, those without entry
   * last (docs/features/17-population.md, "Page « Population »").
   */
  sorted(inhabitants: Inhabitant[], locale: string) {
    const byName = (one: Inhabitant, other: Inhabitant) =>
      one.displayName.localeCompare(other.displayName, locale)
    const departure = (inhabitant: Inhabitant) => inhabitant.departedAt?.toMillis() ?? -Infinity
    return {
      current: inhabitants.filter((one) => !one.isFormer && !one.isPlanned).sort(byName),
      planned: inhabitants.filter((one) => one.isPlanned).sort(byName),
      former: inhabitants
        .filter((one) => one.isFormer)
        .sort((one, other) => departure(other) - departure(one) || byName(one, other)),
    }
  }

  /**
   * A page of the entries of an inhabitant, from the most recent, 50 per
   * page, each with its author and the number after it and before it
   * ("$extras.count_after", "$extras.count_before"): computed on all its
   * entries, then paginated.
   */
  entries(inhabitant: Inhabitant, page: number) {
    return LogEntry.query()
      .where('log_entries.inhabitant_id', inhabitant.id)
      .joinRaw(`join (${countsSql('inhabitant_id = ?')}) as counts on counts.id = log_entries.id`, [
        inhabitant.id,
      ])
      .select('log_entries.*', 'counts.count_after', 'counts.count_before')
      .orderBy('log_entries.occurred_at', 'desc')
      .orderBy('log_entries.id', 'desc')
      .preload('author')
      .preload('photos', (query) => query.preload('author'))
      .paginate(page, ENTRIES_PER_PAGE)
  }

  /**
   * Adds to the "inhabitants" entries of a list the number after and
   * before each ("$extras.count_after", "$extras.count_before"), computed
   * on all the entries of their inhabitants, in one query (the log, and
   * "list_log_entries").
   */
  async addCounts(entries: LogEntry[]) {
    const ids = [...new Set(entries.flatMap(({ inhabitantId }) => inhabitantId ?? []))]
    if (ids.length === 0) {
      return
    }
    const { rows } = await db.rawQuery<{ rows: CountRow[] }>(
      countsSql(`inhabitant_id in (${placeholders(ids)})`),
      ids
    )
    const counts = new Map(rows.map((row) => [row.id, row]))
    for (const entry of entries) {
      const row = counts.get(entry.id)
      if (row) {
        entry.$extras.count_after = row.count_after
        entry.$extras.count_before = row.count_before
      }
    }
  }

  /**
   * Adds to the inhabitants their history ("Inhabitant.history"), computed
   * on all their entries, in one query whatever their number and that of
   * their entries.
   */
  async addHistories(inhabitants: Inhabitant[]) {
    if (inhabitants.length === 0) {
      return
    }
    const ids = inhabitants.map(({ id }) => id)
    const { rows } = await db.rawQuery<{ rows: CountRow[] }>(
      `${countsSql(`inhabitant_id in (${placeholders(ids)})`)} order by occurred_at, id`,
      ids
    )
    const entries = Map.groupBy(rows, (row) => row.inhabitant_id)
    for (const inhabitant of inhabitants) {
      inhabitant.$extras.history = this.historyOf(inhabitant, entries.get(inhabitant.id) ?? [])
    }
  }

  /**
   * Creates an inhabitant with its first entry, an arrival unless told
   * otherwise, with the user as its author: both or neither.
   *
   * @throws PopulationException when its displayed name is taken on the
   * vivarium
   */
  async create(vivarium: Vivarium, author: User, data: CreateInhabitantData) {
    const created = await this.withUniqueName(() =>
      db.transaction(async (trx) => {
        await vivarium.lockUnarchived(trx)
        const inhabitant = await Inhabitant.create(
          {
            vivariumId: vivarium.id,
            species: data.species,
            scientificName: data.scientificName ?? null,
            name: data.name ?? null,
            kind: data.kind,
            counted: data.counted ?? true,
          },
          { client: trx }
        )
        const entry = await LogEntry.create(
          {
            vivariumId: vivarium.id,
            authorId: author.id,
            category: 'inhabitants',
            occurredAt: data.occurredAt.startOf('minute'),
            inhabitantId: inhabitant.id,
            movement: data.movement ?? 'arrival',
            quantity: data.quantity,
            comment: data.comment ?? null,
          },
          { client: trx }
        )
        return { inhabitant, entry }
      })
    )
    await InhabitantCreated.dispatch(vivarium)
    return created
  }

  /**
   * Plans a new inhabitant (docs/features/18-planned-inhabitants.md,
   * ADR 0016): its card and an arrival or a birth planned that designates
   * it, with its quantity, its date, its comment and its instructions,
   * both or neither. Emits one event per topic once committed.
   *
   * @throws PopulationException when its displayed name is taken on the
   * vivarium
   */
  async plan(vivarium: Vivarium, data: PlanInhabitantData) {
    const created = await this.withUniqueName(() =>
      db.transaction(async (trx) => {
        await vivarium.lockUnarchived(trx)
        const inhabitant = await Inhabitant.create(
          {
            vivariumId: vivarium.id,
            species: data.species,
            scientificName: data.scientificName ?? null,
            name: data.name ?? null,
            kind: data.kind,
            counted: data.counted ?? true,
          },
          { client: trx }
        )
        const planned = await PlannedEntry.create(
          {
            vivariumId: vivarium.id,
            category: 'inhabitants',
            inhabitantId: inhabitant.id,
            movement: data.movement ?? 'arrival',
            quantity: data.quantity ?? null,
            comment: data.comment ?? null,
            instructions: data.instructions ?? null,
            dueOn: data.dueOn ? DateTime.fromISO(data.dueOn, { zone: 'utc' }) : null,
          },
          { client: trx }
        )
        return { inhabitant, planned }
      })
    )
    await InhabitantCreated.dispatch(vivarium)
    await PlannedEntryCreated.dispatch(vivarium)
    return created
  }

  /**
   * Saves the edited card of an inhabitant; fauna or flora does not
   * change. Counting it again is refused while one of its entries is a
   * birth or a death without quantity, which a counted inhabitant does not
   * have; it changes no number. Not counting it changes only how its
   * number is shown.
   *
   * @throws E_ROW_NOT_FOUND when it no longer exists
   * @throws PopulationException when its displayed name is taken, or it
   * cannot be counted
   */
  async update(vivarium: Vivarium, inhabitant: Inhabitant, data: UpdateInhabitantData) {
    await this.withUniqueName(() =>
      db.transaction(async (trx) => {
        await vivarium.lockUnarchived(trx)
        const locked = await this.lock(trx, vivarium, inhabitant.id, 'noKeyUpdate')
        if (!locked) {
          throw new lucidErrors.E_ROW_NOT_FOUND()
        }
        const counted = data.counted ?? locked.counted
        if (counted && !locked.counted) {
          const uncounted = await trx
            .from('log_entries')
            .where('inhabitant_id', locked.id)
            .whereIn('movement', ['birth', 'death'])
            .whereNull('quantity')
            .select('id')
            .first()
          if (uncounted) {
            throw new PopulationException('counted', 'E_INHABITANT_UNCOUNTED_ENTRIES')
          }
        }
        await locked
          .useTransaction(trx)
          .merge({
            species: data.species,
            scientificName: data.scientificName ?? null,
            name: data.name ?? null,
            counted,
          })
          .save()
      })
    )
    await InhabitantUpdated.dispatch(vivarium)
  }

  /**
   * Deletes an inhabitant that no entry, recurring task nor planned entry
   * designates: an inhabitant that left is a former one, not deleted. The
   * foreign keys refuse it too.
   *
   * @throws E_ROW_NOT_FOUND when it was already deleted
   * @throws PopulationException when something designates it
   */
  async destroy(vivarium: Vivarium, inhabitant: Inhabitant) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const locked = await this.lock(trx, vivarium, inhabitant.id, 'update')
      if (!locked) {
        throw new lucidErrors.E_ROW_NOT_FOUND()
      }
      const designating = (table: string) =>
        trx.from(table).where('inhabitant_id', locked.id).select('id').first()
      if (await designating('log_entries')) {
        throw new PopulationException('inhabitant', 'E_INHABITANT_HAS_ENTRIES', { notified: true })
      }
      if ((await designating('recurring_tasks')) || (await designating('planned_entries'))) {
        throw new PopulationException('inhabitant', 'E_INHABITANT_DESIGNATED', { notified: true })
      }
      await trx.from('inhabitants').where('id', locked.id).delete()
    })
    await InhabitantDeleted.dispatch(vivarium)
  }

  /**
   * Whether the inhabitant can be deleted: no entry, recurring task nor
   * planned entry designates it. One query.
   */
  async isDeletable(inhabitant: Inhabitant) {
    return !(await this.isDesignated(db.connection(), inhabitant.id))
  }

  /**
   * Whether the inhabitant is planned, read in the transaction of a
   * write that holds the lock of its row: no entry, and an arrival or a
   * birth planned designates it. One query.
   */
  async isPlannedIn(trx: TransactionClientContract, inhabitantId: string) {
    const { rows } = await trx.rawQuery<{ rows: { planned: boolean }[] }>(
      `select not exists (select 1 from log_entries where inhabitant_id = :id)
        and exists (select 1 from planned_entries where inhabitant_id = :id
          and movement in ('arrival', 'birth')) as planned`,
      { id: inhabitantId }
    )
    return rows[0].planned
  }

  /**
   * Deletes the card of an inhabitant after its arrival or birth planned
   * was dropped in the transaction (docs/features/18-planned-inhabitants.md,
   * "Renoncer"), when it has no entry and nothing else designates it: its
   * row is locked for update after the vivarium and the planned entry,
   * then its entries and what designates it are read again. A write that
   * designates it meanwhile wins or waits. Whether it was deleted.
   */
  async deleteIfAbandoned(trx: TransactionClientContract, vivarium: Vivarium, id: string) {
    const locked = await this.lock(trx, vivarium, id, 'update')
    if (!locked) {
      return false
    }
    if (await this.isDesignated(trx, locked.id)) {
      return false
    }
    await trx.from('inhabitants').where('id', locked.id).delete()
    return true
  }

  /**
   * The inhabitant of an entry or of a template, read under lock in the
   * transaction that writes it, after the vivarium and the recurring task
   * or the planned entry it completes (docs/data-model.md, "inhabitants"):
   * "noKeyUpdate" for an entry, whose number is checked, which does not
   * block the foreign keys of a template; "keyShare" for a template, which
   * only keeps it from being deleted.
   *
   * @throws PopulationException when it is not one of the vivarium, or no
   * longer exists
   */
  async lockFor(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    id: string,
    mode: 'noKeyUpdate' | 'keyShare'
  ) {
    const inhabitant = await this.lock(trx, vivarium, id, mode)
    if (!inhabitant) {
      throw new PopulationException('inhabitantId', 'E_INHABITANT_NOT_FOUND')
    }
    return inhabitant
  }

  /**
   * Checks the rules of the number on all the entries of an inhabitant,
   * read again under the lock of its row once an entry is written
   * (docs/features/17-population.md, "Nombre"): never negative, nothing to
   * remove at 0, and a quantity on its oldest entry. The first entry that
   * breaks one is reported: the one written ("written"), or a following
   * one, with its instant; as a notification for a deletion.
   *
   * @throws PopulationException on the quantity
   */
  async checkNumber(
    trx: TransactionClientContract,
    inhabitantId: string,
    written: { id: string } | 'deletion'
  ) {
    const { rows } = await trx.rawQuery<{ rows: CountRow[] }>(
      `${countsSql('inhabitant_id = ?')} order by occurred_at, id`,
      [inhabitantId]
    )
    const notified = written === 'deletion'
    for (const row of rows) {
      const own = written !== 'deletion' && row.id === written.id
      const at = DateTime.fromJSDate(row.occurred_at)
      const before = row.count_before === null ? null : Number(row.count_before)
      if (row.quantity === null && row.movement !== 'census') {
        if (before === null) {
          throw new PopulationException('quantity', 'E_POPULATION_FIRST_WITHOUT_QUANTITY', {
            notified,
          })
        }
        if (before === 0) {
          throw new PopulationException(
            'quantity',
            own ? 'E_POPULATION_EMPTY' : 'E_POPULATION_EMPTY_LATER',
            { at, notified }
          )
        }
      }
      if (Number(row.count_after) < 0) {
        throw new PopulationException(
          'quantity',
          own ? 'E_POPULATION_NEGATIVE' : 'E_POPULATION_NEGATIVE_LATER',
          { count: before ?? 0, at, notified }
        )
      }
    }
  }

  /**
   * Species already entered on the inhabitants of the vivariums the user
   * sees (owned or shared with them, archived included), 100 at most,
   * from the most recently created. Two that differ only by case are one,
   * as on the most recent inhabitant, with its scientific name and fauna
   * or flora. One query.
   */
  async speciesSuggestions(user: User): Promise<SpeciesSuggestion[]> {
    const visible = visibleVivariumIds(user)
    const { rows } = await db.rawQuery<{
      rows: { species: string; scientific_name: string | null; kind: string }[]
    }>(
      `select species, scientific_name, kind from (
          select distinct on (lower(species)) species, scientific_name, kind, created_at, id
          from inhabitants
          where vivarium_id in (${visible.sql})
          order by lower(species), created_at desc, id desc
        ) latest
        order by created_at desc, id desc
        limit :limit`,
      { ...visible.bindings, limit: MAX_SUGGESTIONS }
    )
    return rows.map((row) => ({
      species: row.species,
      scientificName: row.scientific_name,
      kind: row.kind,
    }))
  }

  /**
   * The inhabitants matched, with the summary of their entries, and,
   * for those without entry, whether arrivals or births planned
   * designate them, only births or not: in the same query.
   */
  private withNumber(condition: string, bindings: unknown[]) {
    return Inhabitant.query()
      .joinRaw(
        `left join (${summarySql(condition)}) as population on population.inhabitant_id = inhabitants.id
        left join lateral (
          select bool_and(planned_entries.movement = 'birth') as births_only
          from planned_entries
          where planned_entries.inhabitant_id = inhabitants.id
            and planned_entries.movement in ('arrival', 'birth')
            and population.inhabitant_id is null
          having count(*) > 0
        ) as expected on true`,
        bindings as any[]
      )
      .select(
        'inhabitants.*',
        'population.current_count',
        'population.first_at',
        'population.departed_at',
        'expected.births_only as planned_births_only'
      )
  }

  /**
   * The history of an inhabitant from its entries, the oldest first.
   */
  private historyOf(inhabitant: Inhabitant, rows: CountRow[]): InhabitantHistory {
    const entries = rows.map((row) => {
      const count = Number(row.count_after)
      const isFirst = row.count_before === null
      return {
        occurredAt: DateTime.fromJSDate(row.occurred_at),
        count,
        movement: row.movement,
        isFirst,
        isLaterCensus: row.movement === 'census' && !isFirst,
        change: count - Number(row.count_before ?? 0),
      }
    })

    const last = entries.findLast(
      ({ isFirst, isLaterCensus, change }) => isLaterCensus || (!isFirst && change !== 0)
    )
    const lastChange = last
      ? { occurredAt: last.occurredAt, difference: last.isLaterCensus ? null : last.change }
      : null

    /**
     * The curve of a former inhabitant ends at its departure, the first of
     * the entries that end the list with a number of 0.
     */
    const end = entries.findLastIndex(({ count }) => count > 0) + 2
    const hasCurve = entries.length > 1 && end > 1
    const evolution = (hasCurve ? entries.slice(0, end) : []).map((entry) => {
      const { occurredAt, count, movement, isFirst, isLaterCensus, change } = entry
      const hidden = isFirst || (isLaterCensus && !inhabitant.counted)
      return { occurredAt, count, movement, difference: hidden ? null : change || null }
    })

    const total = (movement: Movement) =>
      entries
        .filter((entry) => entry.movement === movement && (movement !== 'census' || !entry.isFirst))
        .reduce((sum, { change }) => sum + change, 0)
    const [first] = entries
    const summary: InhabitantSummary = {
      presentAtStart: (first?.movement === 'census' && first.count) || null,
      arrived: total('arrival') || null,
      born: total('birth') || null,
      died: -total('death') || null,
      removed: -total('removal') || null,
      censusDifference: (inhabitant.counted && total('census')) || null,
      lastCensusAt: entries.findLast(({ isLaterCensus }) => isLaterCensus)?.occurredAt ?? null,
    }
    return {
      lastChange,
      evolution,
      summary: Object.values(summary).some((value) => value !== null) ? summary : null,
    }
  }

  private async lock(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    id: string,
    mode: 'noKeyUpdate' | 'keyShare' | 'update'
  ) {
    const query = Inhabitant.query({ client: trx })
      .where('vivarium_id', vivarium.id)
      .where('id', id)
    if (mode === 'noKeyUpdate') {
      query.knexQuery.forNoKeyUpdate()
    } else if (mode === 'keyShare') {
      query.knexQuery.forKeyShare()
    } else {
      query.forUpdate()
    }
    return query.first()
  }

  /**
   * Whether an entry, a recurring task or a planned entry designates the
   * inhabitant: one query.
   */
  private async isDesignated(client: QueryClientContract, id: string) {
    const { rows } = await client.rawQuery<{ rows: { designated: boolean }[] }>(
      `select exists (select 1 from log_entries where inhabitant_id = :id)
        or exists (select 1 from recurring_tasks where inhabitant_id = :id)
        or exists (select 1 from planned_entries where inhabitant_id = :id) as designated`,
      { id }
    )
    return rows[0].designated
  }

  /**
   * Turns a violation of the unique displayed name, by a creation or an
   * edit, into an error on the name.
   */
  private async withUniqueName<Result>(write: () => Promise<Result>) {
    try {
      return await write()
    } catch (error) {
      const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string }
      if (code === '23505' && constraint === DISPLAY_NAME_INDEX) {
        throw new PopulationException('name', 'E_INHABITANT_NAME_TAKEN')
      }
      throw error
    }
  }
}
