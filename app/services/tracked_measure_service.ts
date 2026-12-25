import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { isUniqueViolation } from '#database/errors'
import type Vivarium from '#models/vivarium'
import MeasureType from '#models/measure_type'
import TrackedMeasure, {
  dueOf,
  type DueStatus,
  targetStatus,
  type Schedule,
  type TargetRange,
} from '#models/tracked_measure'
import { MeasureTypeCatalog } from '#catalog/measure_types'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import TrackedMeasureAlreadyExistsException from '#exceptions/tracked_measure_already_exists_exception'
import InvalidTrackedMeasureOrderException from '#exceptions/invalid_tracked_measure_order_exception'

/**
 * What the home page and "list_vivariums" tell of the tracked measures
 * of a vivarium (docs/features/10-target-ranges.md,
 * docs/features/14-measure-schedule.md): how many have a last value out
 * of limits or to watch, whether all is on target, and the codes of the
 * stale types and of those to measure, each in the order of the tracked
 * measures.
 */
export interface MeasureOverview {
  statusCounts: { alert: number; watch: number }
  /**
   * At least one tracked measure has a status, and all those that have one
   * are on target and none of them is stale
   * (docs/features/19-interface-redesign.md, "Accueil").
   */
  allOnTarget: boolean
  staleTypes: string[]
  dueTypes: string[]
  /**
   * The tracked measures that have a duration, in their order, with their
   * level and when they are to be measured again and become stale: the
   * agenda and its days (docs/features/15-routine.md).
   */
  scheduled: ScheduledMeasure[]
}

/**
 * A tracked measure with a duration, at the instant of the overview.
 */
export interface ScheduledMeasure {
  code: string
  dueStatus: DueStatus | null
  dueAt: DateTime | null
  staleAt: DateTime | null
  lastMeasuredAt: DateTime | null
}

type RangesAndSchedule = TargetRange & Schedule

/**
 * Operations on the tracked measures of a vivarium, callable outside HTTP
 * (docs/features/05-tracked-measures.md). The caller authorizes with
 * VivariumPolicy and validates the codes against the offered catalog
 * entries. Removing a tracked measure never deletes measures. Each change
 * checks again under lock that the vivarium is not archived, against a
 * concurrent archiving.
 */
@inject()
export class TrackedMeasureService {
  constructor(protected catalog: MeasureTypeCatalog) {}

  /**
   * Tracked measures of the vivarium in their order, with their type.
   */
  list(vivarium: Vivarium) {
    return vivarium
      .related('trackedMeasures')
      .query()
      .preload('measureType')
      .orderBy('position', 'asc')
  }

  /**
   * Types of the catalog still offered that the vivarium does not track,
   * in catalog order.
   */
  async addableTypes(vivarium: Vivarium) {
    const codes = this.catalog.offered().map((entry) => entry.code)
    return MeasureType.query()
      .whereIn('code', codes)
      .whereNotIn(
        'id',
        TrackedMeasure.query().where('vivarium_id', vivarium.id).select('measure_type_id')
      )
      .orderBy('position', 'asc')
  }

  /**
   * Tracks the default types of the profile of a new vivarium, in catalog
   * order, within its creation transaction, with their recommended target
   * ranges (docs/features/10-target-ranges.md) and their default schedule
   * (docs/features/14-measure-schedule.md).
   */
  async createDefaults(vivarium: Vivarium, trx: TransactionClientContract) {
    const codes = this.catalog.defaultsFor(vivarium.profile).map((entry) => entry.code)
    if (codes.length === 0) {
      return
    }
    const types = await MeasureType.query({ client: trx })
      .whereIn('code', codes)
      .orderBy('position', 'asc')
    await TrackedMeasure.createMany(
      types.map((type, position) => ({
        vivariumId: vivarium.id,
        measureTypeId: type.id,
        position,
        ...this.catalog.recommendedFor(type.code, vivarium.waterType),
        ...this.catalog.scheduleFor(type.code),
      })),
      { client: trx }
    )
  }

  /**
   * Tracks one more type, in last position, with its recommended target
   * range and its default schedule. A type already tracked is refused,
   * including by two concurrent requests (unique constraint).
   */
  async add(vivarium: Vivarium, code: string) {
    const type = await MeasureType.findByOrFail('code', code)
    return db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const existing = await TrackedMeasure.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .where('measure_type_id', type.id)
        .first()
      if (existing) {
        throw new TrackedMeasureAlreadyExistsException()
      }
      const last = await TrackedMeasure.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .orderBy('position', 'desc')
        .first()
      const position = last ? last.position + 1 : 0
      try {
        return await TrackedMeasure.create(
          {
            vivariumId: vivarium.id,
            measureTypeId: type.id,
            position,
            ...this.catalog.recommendedFor(type.code, vivarium.waterType),
            ...this.catalog.scheduleFor(type.code),
          },
          { client: trx }
        )
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new TrackedMeasureAlreadyExistsException()
        }
        throw error
      }
    })
  }

  /**
   * Replaces the four bounds of the target range and the two durations of
   * the schedule of a tracked measure, validated by the caller
   * (rangesAndScheduleValidator). The values are either given, or
   * resolved from the row read under lock: a caller that changes only
   * some of them (the assistants) merges and validates against what is
   * saved at that moment, not against the copy it read before. The
   * database also refuses bounds out of order and durations out of their
   * limits. A tracked measure removed meanwhile is not found
   * (E_ROW_NOT_FOUND): saving it would update nothing.
   */
  async setRangesAndSchedule(
    vivarium: Vivarium,
    trackedMeasure: TrackedMeasure,
    values: RangesAndSchedule | ((saved: TrackedMeasure) => Promise<RangesAndSchedule>)
  ) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      /**
       * The row lock keeps a concurrent removal or change from committing
       * before the update. The update is made on the row read under it:
       * the given copy may be older than a concurrent change, and saving
       * it would write only the columns that differ from that old copy.
       */
      const saved = await TrackedMeasure.query({ client: trx })
        .where('id', trackedMeasure.id)
        .forUpdate()
        .firstOrFail()
      const resolved = typeof values === 'function' ? await values(saved) : values
      await saved.merge(resolved).save()
      trackedMeasure.merge(resolved)
      trackedMeasure.$hydrateOriginals()
    })
  }

  /**
   * Current target range of each tracked type of the vivarium, by measure
   * type id: applied to past values in the activity
   * (docs/features/10-target-ranges.md).
   */
  async targetRanges(vivarium: Vivarium): Promise<Map<string, TargetRange>> {
    const trackedMeasures = await TrackedMeasure.query().where('vivariumId', vivarium.id)
    return new Map(trackedMeasures.map((tracked) => [tracked.measureTypeId, tracked.targetRange]))
  }

  /**
   * The overview of the tracked measures of each vivarium at an instant,
   * in one query whatever the number of vivariums and of tracked
   * measures (docs/data-model.md): the last value of each tracked measure
   * that has a bound or a duration, with its instant, none for a tracked
   * measure never measured, which has no status but may be to measure. An
   * archived vivarium has neither status counted nor level: the query
   * leaves it out.
   */
  async overviews(vivariums: Vivarium[], now: DateTime) {
    const overviews = new Map<string, MeasureOverview>(
      vivariums.map(({ id }) => [
        id,
        {
          statusCounts: { alert: 0, watch: 0 },
          allOnTarget: false,
          staleTypes: [],
          dueTypes: [],
          scheduled: [],
        },
      ])
    )
    const inService = vivariums.filter((vivarium) => !vivarium.isArchived)
    if (inService.length === 0) {
      return overviews
    }
    const rows: (Record<keyof TargetRange, string | null> &
      Schedule & {
        vivarium_id: string
        code: string
        value: string | null
        measured_at: Date | null
      })[] = await db
      .from('tracked_measures as t')
      .join('measure_types as mt', 'mt.id', 't.measure_type_id')
      .joinRaw(
        `left join lateral (
          select m.value, m.measured_at from measures m
          where m.vivarium_id = t.vivarium_id and m.measure_type_id = t.measure_type_id
          order by m.measured_at desc
          limit 1
        ) as last on true`
      )
      .select(
        't.vivarium_id',
        'mt.code',
        'last.value',
        'last.measured_at',
        't.alert_min as alertMin',
        't.target_min as targetMin',
        't.target_max as targetMax',
        't.alert_max as alertMax',
        't.measure_every_days as measureEveryDays',
        't.stale_after_days as staleAfterDays'
      )
      .whereIn(
        't.vivarium_id',
        inService.map(({ id }) => id)
      )
      .where((query) =>
        query
          .whereNotNull('t.alert_min')
          .orWhereNotNull('t.target_min')
          .orWhereNotNull('t.target_max')
          .orWhereNotNull('t.alert_max')
          .orWhereNotNull('t.measure_every_days')
          .orWhereNotNull('t.stale_after_days')
      )
      .orderBy('t.position', 'asc')
    const toNumber = (value: string | null) => (value === null ? null : Number(value))
    const reassuring = new Map<string, boolean>()
    for (const row of rows) {
      const overview = overviews.get(row.vivarium_id)!
      const status = targetStatus(
        {
          alertMin: toNumber(row.alertMin),
          targetMin: toNumber(row.targetMin),
          targetMax: toNumber(row.targetMax),
          alertMax: toNumber(row.alertMax),
        },
        toNumber(row.value)
      )
      if (status === 'alert' || status === 'watch') {
        overview.statusCounts[status]++
      }
      const lastMeasuredAt = row.measured_at ? DateTime.fromJSDate(row.measured_at).toUTC() : null
      const { dueStatus, dueAt } = dueOf(row, lastMeasuredAt, now)
      if (status !== null) {
        const onTarget = status === 'on_target' && dueStatus !== 'stale'
        reassuring.set(row.vivarium_id, onTarget && (reassuring.get(row.vivarium_id) ?? true))
      }
      if (row.measureEveryDays !== null || row.staleAfterDays !== null) {
        overview.scheduled.push({
          code: row.code,
          dueStatus,
          dueAt,
          staleAt:
            lastMeasuredAt && row.staleAfterDays !== null
              ? lastMeasuredAt.plus({ hours: 24 * row.staleAfterDays })
              : null,
          lastMeasuredAt,
        })
      }
      if (dueStatus === 'stale') {
        overview.staleTypes.push(row.code)
      } else if (dueStatus === 'due') {
        overview.dueTypes.push(row.code)
      }
    }
    for (const [vivariumId, allOnTarget] of reassuring) {
      overviews.get(vivariumId)!.allOnTarget = allOnTarget
    }
    return overviews
  }

  /**
   * Stops tracking a type: its measures are kept, its target range and
   * its schedule are lost.
   */
  async remove(vivarium: Vivarium, trackedMeasure: TrackedMeasure) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      await trackedMeasure.useTransaction(trx).delete()
    })
  }

  /**
   * Saves a new order, given as the ids of all the tracked measures of
   * the vivarium. A list that is not exactly these ids is refused.
   */
  async reorder(vivarium: Vivarium, ids: string[]) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const tracked = await TrackedMeasure.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .select('id')
        .forUpdate()
      const current = new Set(tracked.map(({ id }) => id))
      const given = new Set(ids)
      if (
        given.size !== ids.length ||
        given.size !== current.size ||
        ids.some((id) => !current.has(id))
      ) {
        throw new InvalidTrackedMeasureOrderException()
      }

      /**
       * One query whatever the number of tracked measures: the position
       * of each id is its index in the list.
       */
      await trx.rawQuery(
        `update tracked_measures
          set position = ordered.position - 1, updated_at = now()
          from unnest(?::uuid[]) with ordinality as ordered(id, position)
          where tracked_measures.id = ordered.id`,
        [ids]
      )
    })
  }
}
