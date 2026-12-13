import { DateTime } from 'luxon'
import { compose } from '@adonisjs/core/helpers'
import { InhabitantSchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'

/**
 * Fauna or flora (docs/CONTEXT.md, "Habitant"), mirrored by the
 * "inhabitants_kind_check" constraint. Set when it is created.
 */
export const INHABITANT_KINDS = ['fauna', 'flora'] as const
export type InhabitantKind = (typeof INHABITANT_KINDS)[number]

/**
 * A group of individuals of one species living in a vivarium, or a single
 * one with a name (docs/CONTEXT.md, "Habitant",
 * docs/features/17-population.md). Its number is never stored: it is
 * computed from its entries of the log (ADR 0015).
 *
 * Read by InhabitantService with its number: "$extras.current_count"
 * (null without entry), "$extras.first_at" (instant of its first entry)
 * and "$extras.departed_at" (its departure, null while it is current).
 */
export default class Inhabitant extends compose(InhabitantSchema, withUuidV7) {
  declare kind: InhabitantKind

  /**
   * Its name when it has one, its species otherwise: unique in its
   * vivarium, case ignored.
   */
  get displayName() {
    return this.name ?? this.species
  }

  /**
   * Its current number, 0 without entry.
   */
  get currentCount(): number {
    return Number(this.$extras.current_count ?? 0)
  }

  /**
   * A current inhabitant has individuals, an estimate included; a former
   * one has none, or no entry.
   */
  get isFormer() {
    return this.currentCount === 0
  }

  get firstAt(): DateTime | null {
    return this.instant(this.$extras.first_at)
  }

  get departedAt(): DateTime | null {
    return this.isFormer ? this.instant(this.$extras.departed_at) : null
  }

  private instant(value: Date | null | undefined) {
    return value ? DateTime.fromJSDate(value).toUTC() : null
  }
}
