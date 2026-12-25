import { DateTime } from 'luxon'
import { compose } from '@adonisjs/core/helpers'
import { InhabitantSchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import type { InhabitantHistory } from '#services/inhabitant_service'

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
 * and "$extras.departed_at" (its departure, null while it is current),
 * and, without entry, "$extras.planned_births_only" (null unless an
 * arrival or a birth planned designates it; true when all of them are
 * births), never stored (ADR 0016).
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
   * A planned inhabitant has no entry, and an arrival or a birth planned
   * designates it (docs/features/18-planned-inhabitants.md): neither
   * current nor former.
   */
  get isPlanned() {
    return (
      this.$extras.planned_births_only !== null && this.$extras.planned_births_only !== undefined
    )
  }

  /**
   * How a planned inhabitant is expected: "birth" when all its arrivals
   * and births planned are births, "arrival" otherwise; null when it is
   * not planned.
   */
  get plannedMovement(): 'arrival' | 'birth' | null {
    if (!this.isPlanned) {
      return null
    }
    return this.$extras.planned_births_only ? 'birth' : 'arrival'
  }

  /**
   * A current inhabitant has individuals, an estimate included; a former
   * one has none, or no entry without being planned.
   */
  get isFormer() {
    return this.currentCount === 0 && !this.isPlanned
  }

  get firstAt(): DateTime | null {
    return this.instant(this.$extras.first_at)
  }

  get departedAt(): DateTime | null {
    return this.isFormer ? this.instant(this.$extras.departed_at) : null
  }

  /**
   * What all its entries say of its number, read by
   * "InhabitantService.addHistories".
   */
  get history(): InhabitantHistory {
    return this.$extras.history
  }

  private instant(value: Date | null | undefined) {
    return value ? DateTime.fromJSDate(value).toUTC() : null
  }
}
