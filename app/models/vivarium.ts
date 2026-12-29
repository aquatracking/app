import { compose } from '@adonisjs/core/helpers'
import { belongsTo, hasMany, hasOne, scope } from '@adonisjs/lucid/orm'
import User from '#models/user'
import Photo from '#models/photo'
import Device from '#models/device'
import Measure from '#models/measure'
import TrackedMeasure from '#models/tracked_measure'
import VivariumMember from '#models/vivarium_member'
import type { BelongsTo, HasMany, HasOne } from '@adonisjs/lucid/types/relations'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import { VivariumSchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import ArchivedVivariumException from '#exceptions/archived_vivarium_exception'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

/**
 * Kinds of vivarium, water types and climates (docs/CONTEXT.md), mirrored
 * by the CHECK constraints of the "vivariums" table.
 */
export const VIVARIUM_KINDS = ['aquarium', 'terrarium', 'paludarium'] as const
export type VivariumKind = (typeof VIVARIUM_KINDS)[number]

export const WATER_TYPES = ['fresh', 'brackish', 'salt'] as const
export type WaterType = (typeof WATER_TYPES)[number]

export const CLIMATES = ['tropical', 'desert', 'temperate'] as const
export type Climate = (typeof CLIMATES)[number]

/**
 * Whether a kind of vivarium has a water type and a climate: required when
 * it has, absent otherwise ("vivariums_profile_check").
 */
export function hasWaterType(kind: VivariumKind) {
  return kind !== 'terrarium'
}

export function hasClimate(kind: VivariumKind) {
  return kind !== 'aquarium'
}

/**
 * Profile of a vivarium (docs/CONTEXT.md): its kind, water type and
 * climate. Determines the default tracked measures.
 */
export interface VivariumProfile {
  kind: VivariumKind
  waterType: WaterType | null
  climate: Climate | null
}

/**
 * Shape of a tank, seen from the front: length ÷ height, within bounds
 * beyond which its drawing would be too narrow or too long, and without
 * one of the two dimensions. The forms receive them, to draw the
 * dimensions being typed (docs/features/21-tank-shape-and-framing.md).
 */
export const TANK_SHAPES = { min: 0.6, max: 3.3, default: 9 / 4 }

export default class Vivarium extends compose(VivariumSchema, withUuidV7) {
  declare kind: VivariumKind
  declare waterType: WaterType | null
  declare climate: Climate | null

  /**
   * The owner (docs/CONTEXT.md, "Propriétaire"): the user who created it.
   */
  @belongsTo(() => User, { foreignKey: 'userId' })
  declare owner: BelongsTo<typeof User>

  /**
   * The users it is shared with, the owner excepted
   * (docs/features/11-sharing.md).
   */
  @hasMany(() => VivariumMember)
  declare members: HasMany<typeof VivariumMember>

  @hasMany(() => TrackedMeasure)
  declare trackedMeasures: HasMany<typeof TrackedMeasure>

  @hasMany(() => Measure)
  declare measures: HasMany<typeof Measure>

  /**
   * Its sensors, active or disabled (docs/features/12-sensors.md).
   */
  @hasMany(() => Device)
  declare devices: HasMany<typeof Device>

  /**
   * Its photos, hidden ones included (docs/features/22-gallery.md).
   */
  @hasMany(() => Photo)
  declare photos: HasMany<typeof Photo>

  /**
   * The photo its tank shows, null without any: the drawing of its kind
   * is shown instead. To preload for every page that shows a tank
   * (VivariumTransformer).
   */
  @hasOne(() => Photo, { onQuery: (query) => query.where('is_cover', true) })
  declare cover: HasOne<typeof Photo>

  /**
   * Vivariums the user owns or is a member of
   * (docs/features/11-sharing.md).
   */
  static accessibleBy = scope<
    typeof Vivarium,
    (query: ModelQueryBuilderContract<typeof Vivarium>, user: User) => void
  >((query, user) => {
    query.where((accessible) => {
      accessible
        .where('user_id', user.id)
        .orWhereHas('members', (members) => members.where('user_id', user.id))
    })
  })

  /**
   * Adds what the cards and the header show of the sharing, in the same
   * query: the owner (preloaded, one query for the whole list) and the
   * number of members, as "$extras.membersCount".
   */
  static withSharing = scope((query: ModelQueryBuilderContract<typeof Vivarium>) => {
    query.preload('owner').withCount('members', (members) => members.as('membersCount'))
  })

  /**
   * Vivariums in service, shown on the home page.
   */
  static active = scope((query) => {
    query.whereNull('archived_at')
  })

  /**
   * Archived vivariums (docs/CONTEXT.md, "Archivage").
   */
  static archived = scope((query) => {
    query.whereNotNull('archived_at')
  })

  /**
   * Adds the instant of the last reading of each vivarium, as
   * "$extras.lastMeasuredAt" (null without any), in the same query
   * (docs/features/06-measures.md). The measures of the sensors are not
   * readings (docs/features/12-sensors.md).
   */
  static withLastReading = scope((query: ModelQueryBuilderContract<typeof Vivarium>) => {
    query.withAggregate('measures', (measures) =>
      measures.where('source', 'manual').max('measured_at').as('lastMeasuredAt')
    )
  })

  /**
   * Adds the instant of the most recent measure of the active sensors of
   * each vivarium, as "$extras.lastDeviceMeasuredAt" (null without an
   * active sensor or a measure), in the same query
   * (docs/features/19-interface-redesign.md, "Accueil"). The last measure
   * of each sensor is read from the index ("device_id", "measured_at"),
   * whatever the number of its measures.
   */
  static withLastDeviceMeasure = scope((query: ModelQueryBuilderContract<typeof Vivarium>) => {
    query.withAggregate('devices', (devices) =>
      devices
        .joinRaw(
          `cross join lateral (
            select m.measured_at from measures m
            where m.device_id = devices.id
            order by m.measured_at desc
            limit 1
          ) as last`
        )
        .whereNull('devices.disabled_at')
        .max('last.measured_at')
        .as('lastDeviceMeasuredAt')
    )
  })

  get profile(): VivariumProfile {
    return { kind: this.kind, waterType: this.waterType, climate: this.climate }
  }

  /**
   * The shape of its tank, given by its dimensions. The pages receive it
   * and never compute it.
   */
  get tankShape() {
    if (this.lengthCm === null || this.heightCm === null) {
      return TANK_SHAPES.default
    }
    return Math.min(Math.max(this.lengthCm / this.heightCm, TANK_SHAPES.min), TANK_SHAPES.max)
  }

  /**
   * An archived vivarium is read-only, except for unarchiving it.
   */
  get isArchived() {
    return this.archivedAt !== null
  }

  /**
   * Locks the row of the vivarium until the end of the transaction of a
   * change, then checks again that it is not archived. Archiving, which
   * writes the row, waits for these transactions; a change that waited
   * for an archiving is refused (docs/features/04-vivariums.md).
   *
   * In shared mode for a change of its content (log, tracked measures,
   * date and caption of a photo), which does not write the row; for
   * writing when the change writes it (form), so that two of them cannot
   * deadlock, when it depends on which photo is the cover
   * (docs/features/22-gallery.md), and for the readings, whose notes are joined one change at a time
   * (docs/adr/0018-note-de-releve-hors-du-journal.md).
   *
   * @throws ArchivedVivariumException when it was archived meanwhile
   */
  async lockUnarchived(trx: TransactionClientContract, mode: 'share' | 'update' = 'share') {
    const locked = await Vivarium.query({ client: trx })
      .where('id', this.id)
      .select('archived_at')
      .if(mode === 'share', (query) => query.forShare())
      .if(mode === 'update', (query) => query.forUpdate())
      .firstOrFail()
    if (locked.isArchived) {
      throw new ArchivedVivariumException()
    }
  }
}
