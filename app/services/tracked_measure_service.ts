import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { isUniqueViolation } from '#database/errors'
import type Vivarium from '#models/vivarium'
import MeasureType from '#models/measure_type'
import TrackedMeasure, { targetStatus, type TargetRange } from '#models/tracked_measure'
import { MeasureTypeCatalog } from '#catalog/measure_types'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import TrackedMeasureAlreadyExistsException from '#exceptions/tracked_measure_already_exists_exception'
import InvalidTrackedMeasureOrderException from '#exceptions/invalid_tracked_measure_order_exception'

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
   * ranges (docs/features/10-target-ranges.md).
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
      })),
      { client: trx }
    )
  }

  /**
   * Tracks one more type, in last position, with its recommended target
   * range. A type already tracked is
   * refused, including by two concurrent requests (unique constraint).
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
   * Replaces the four bounds of the target range of a tracked measure,
   * validated by the caller (targetRangeValidator). The database also
   * refuses bounds out of order. A tracked measure removed meanwhile is
   * not found (E_ROW_NOT_FOUND): saving it would update nothing.
   */
  async setTargetRange(vivarium: Vivarium, trackedMeasure: TrackedMeasure, range: TargetRange) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      /**
       * The row lock keeps a concurrent removal from committing before
       * the update.
       */
      await TrackedMeasure.query({ client: trx })
        .where('id', trackedMeasure.id)
        .forUpdate()
        .firstOrFail()
      await trackedMeasure.useTransaction(trx).merge(range).save()
    })
  }

  /**
   * Current target range of each tracked type of the vivarium, by measure
   * type id: applied to past values in the history
   * (docs/features/10-target-ranges.md).
   */
  async targetRanges(vivarium: Vivarium): Promise<Map<string, TargetRange>> {
    const trackedMeasures = await TrackedMeasure.query().where('vivariumId', vivarium.id)
    return new Map(trackedMeasures.map((tracked) => [tracked.measureTypeId, tracked.targetRange]))
  }

  /**
   * Number of tracked measures of each vivarium whose last value is out
   * of limits or to watch (docs/features/10-target-ranges.md), in one
   * query whatever the number of vivariums and of tracked measures. A
   * vivarium without any has none of them.
   */
  async statusCounts(vivariums: Vivarium[]) {
    const counts = new Map(vivariums.map(({ id }) => [id, { alert: 0, watch: 0 }]))
    if (vivariums.length === 0) {
      return counts
    }
    const rows: (Record<keyof TargetRange, string | null> & {
      vivarium_id: string
      value: string
    })[] = await db
      .from('tracked_measures as t')
      .joinRaw(
        `cross join lateral (
          select m.value from measures m
          where m.vivarium_id = t.vivarium_id and m.measure_type_id = t.measure_type_id
          order by m.measured_at desc
          limit 1
        ) as last`
      )
      .select(
        't.vivarium_id',
        'last.value',
        't.alert_min as alertMin',
        't.target_min as targetMin',
        't.target_max as targetMax',
        't.alert_max as alertMax'
      )
      .whereIn(
        't.vivarium_id',
        vivariums.map(({ id }) => id)
      )
      .where((query) =>
        query
          .whereNotNull('t.alert_min')
          .orWhereNotNull('t.target_min')
          .orWhereNotNull('t.target_max')
          .orWhereNotNull('t.alert_max')
      )
    const toNumber = (value: string | null) => (value === null ? null : Number(value))
    for (const row of rows) {
      const status = targetStatus(
        {
          alertMin: toNumber(row.alertMin),
          targetMin: toNumber(row.targetMin),
          targetMax: toNumber(row.targetMax),
          alertMax: toNumber(row.alertMax),
        },
        Number(row.value)
      )
      if (status === 'alert' || status === 'watch') {
        counts.get(row.vivarium_id)![status]++
      }
    }
    return counts
  }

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
