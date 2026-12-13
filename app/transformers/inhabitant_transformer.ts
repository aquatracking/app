import { iso } from '#helpers/instants'
import type Inhabitant from '#models/inhabitant'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * An inhabitant of a vivarium (docs/features/17-population.md): its card,
 * its displayed name and its number, read by InhabitantService ("count",
 * an estimate when it is not counted), with the instant of its first
 * entry and of its departure (null while it is current, or without
 * entry).
 */
export default class InhabitantTransformer extends BaseTransformer<Inhabitant> {
  toObject() {
    const { firstAt, departedAt } = this.resource
    return {
      ...this.forOption(),
      ...this.pick(this.resource, ['species', 'scientificName', 'name']),
      firstAt: firstAt ? iso(firstAt) : null,
      departedAt: departedAt ? iso(departedAt) : null,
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
    }
  }
}
