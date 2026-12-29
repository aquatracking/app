import User from '#models/user'
import Photo from '#models/photo'
import Inhabitant from '#models/inhabitant'
import { belongsTo, hasMany } from '@adonisjs/lucid/orm'
import { compose } from '@adonisjs/core/helpers'
import { LogEntrySchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import type { DoseUnit, LogCategory, Movement } from '#catalog/log_categories'

/**
 * An entry of the log of a vivarium (docs/CONTEXT.md, "Entrée du
 * journal"): something done to it at an instant, of one category, with
 * the fields of its category and a comment. Not a measure (ADR 0012).
 */
export default class LogEntry extends compose(LogEntrySchema, withUuidV7) {
  declare category: LogCategory
  declare doseUnit: DoseUnit | null
  declare movement: Movement | null

  /**
   * The user who created it, null once their account is deleted
   * (docs/CONTEXT.md, "Auteur").
   */
  @belongsTo(() => User, { foreignKey: 'authorId' })
  declare author: BelongsTo<typeof User>

  /**
   * The inhabitant of an "inhabitants" entry
   * (docs/features/17-population.md).
   */
  @belongsTo(() => Inhabitant)
  declare inhabitant: BelongsTo<typeof Inhabitant>

  /**
   * Its photos, in the order they were sent
   * (docs/features/23-log-photos.md).
   */
  @hasMany(() => Photo, { onQuery: (query) => query.orderBy('id') })
  declare photos: HasMany<typeof Photo>

  /**
   * Share of the net volume of the vivarium a water change renews, in
   * whole percent, half rounded up; 0 when it is less than 1 %, and null
   * when it does not apply: another category, or a vivarium without
   * volume. Computed when shown, from the current volume of the vivarium
   * (docs/features/13-log.md). In integers, hundredths of a liter over
   * tenths: 20.7 L of 60 L is exactly 34.5 %.
   */
  waterChangePercent(vivariumVolumeLiters: number | null) {
    if (
      this.category !== 'water_change' ||
      this.volumeLiters === null ||
      vivariumVolumeLiters === null
    ) {
      return null
    }
    const changed = Math.round(this.volumeLiters * 100)
    const total = Math.round(vivariumVolumeLiters * 10)
    if (changed * 10 < total) {
      return 0
    }
    return Math.floor((changed * 20 + total) / (total * 2))
  }
}
