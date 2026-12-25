import { iso } from '#helpers/instants'
import type Inhabitant from '#models/inhabitant'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * An inhabitant of a vivarium (docs/features/17-population.md): its card,
 * its displayed name and its number, read by InhabitantService ("count",
 * an estimate when it is not counted), with the instant of its first
 * entry and of its departure (null while it is current, or without
 * entry), and, for a planned inhabitant
 * (docs/features/18-planned-inhabitants.md), whether it is expected to
 * arrive or to be born ("plannedMovement": "birth" when all its arrivals
 * and births planned are births, null when it is not planned).
 */
export default class InhabitantTransformer extends BaseTransformer<Inhabitant> {
  toObject() {
    const { firstAt, departedAt } = this.resource
    return {
      ...this.forOption(),
      ...this.pick(this.resource, ['species', 'scientificName', 'name']),
      firstAt: firstAt ? iso(firstAt) : null,
      departedAt: departedAt ? iso(departedAt) : null,
      plannedMovement: this.resource.plannedMovement,
    }
  }

  /**
   * A current inhabitant on the population page
   * (docs/features/19-interface-redesign.md, "Population"): with the last
   * change of its number ("difference" null for a count) and the points of
   * its sparkline, read by "InhabitantService.addHistories".
   */
  forRegister() {
    const { lastChange, evolution } = this.resource.history
    return {
      ...this.toObject(),
      lastChange: lastChange && { ...lastChange, occurredAt: iso(lastChange.occurredAt) },
      points: evolution.map(({ occurredAt, count }) => ({ occurredAt: iso(occurredAt), count })),
    }
  }

  /**
   * An inhabitant as an option of the "Inhabitant" field of a log entry:
   * what the form shows and checks of it.
   */
  forOption() {
    return {
      ...this.pick(this.resource, ['id', 'vivariumId', 'displayName', 'kind', 'counted']),
      count: this.resource.currentCount,
      former: this.resource.isFormer,
      planned: this.resource.isPlanned,
    }
  }
}
