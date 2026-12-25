import { iso } from '#helpers/instants'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { EvolutionPoint } from '#services/inhabitant_service'

/**
 * A point of the curve "Evolution" of an inhabitant
 * (docs/features/19-interface-redesign.md, "Page d'un habitant").
 */
export default class EvolutionPointTransformer extends BaseTransformer<EvolutionPoint> {
  toObject() {
    return {
      ...this.pick(this.resource, ['count', 'movement', 'difference']),
      occurredAt: iso(this.resource.occurredAt),
    }
  }
}
