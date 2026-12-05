import { belongsTo } from '@adonisjs/lucid/orm'
import { compose } from '@adonisjs/core/helpers'
import { v7 as uuidv7 } from 'uuid'
import type { DateTime } from 'luxon'
import Device from '#models/device'
import MeasureType from '#models/measure_type'
import { MeasureSchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

/**
 * Sources of a measure (docs/CONTEXT.md), mirrored by the
 * "measures_source_check" constraint: entered in a reading, or sent by a
 * sensor, then with its "deviceId" ("measures_device_id_check").
 */
export type MeasureSource = 'manual' | 'device'

/**
 * A measure to write over the measure of a sensor (Measure.writeOverDevice).
 */
export interface MeasureWrite {
  vivariumId: string
  measureTypeId: string
  value: number
  measuredAt: DateTime
  deviceId: string | null
  /**
   * Id and creation of a measure moved to another instant, kept.
   */
  id?: string
  createdAt?: DateTime
}

export default class Measure extends compose(MeasureSchema, withUuidV7) {
  declare source: MeasureSource

  @belongsTo(() => MeasureType)
  declare measureType: BelongsTo<typeof MeasureType>

  @belongsTo(() => Device)
  declare device: BelongsTo<typeof Device>

  /**
   * Inserts measures, each replacing the measure of a sensor of its type
   * at its instant, but never a manual one (ADR 0010): one statement per
   * measure, so that a concurrent write cannot slip between a deletion and
   * an insertion. A measure with a "deviceId" is sent by that sensor,
   * else it is manual. Returns the ids of the types written; a type
   * missing from it already had a manual measure at its instant.
   */
  static async writeOverDevice(trx: TransactionClientContract, measures: MeasureWrite[]) {
    const written = new Set<string>()
    for (const measure of measures) {
      const now = new Date()
      const result = await trx.rawQuery(
        `insert into measures
          (id, vivarium_id, measure_type_id, value, measured_at, source, device_id, created_at, updated_at)
        values (?, ?, ?, ?, ?, ?, ?, ?, ?)
        on conflict (vivarium_id, measure_type_id, measured_at) do update set
          value = excluded.value,
          source = excluded.source,
          device_id = excluded.device_id,
          updated_at = excluded.updated_at
        where measures.source = 'device'
        returning measure_type_id`,
        [
          measure.id ?? uuidv7(),
          measure.vivariumId,
          measure.measureTypeId,
          measure.value,
          measure.measuredAt.toISO()!,
          measure.deviceId ? 'device' : 'manual',
          measure.deviceId ?? (null as unknown as string),
          measure.createdAt?.toJSDate() ?? now,
          now,
        ]
      )
      for (const row of result.rows) {
        written.add(row.measure_type_id)
      }
    }
    return written
  }
}
