import { BaseTransformer } from '@adonisjs/core/transformers'
import type { SpeciesSuggestion } from '#services/inhabitant_service'

/**
 * A species suggested by the "New inhabitant" window, with the scientific
 * name and fauna or flora that choosing it pre-fills
 * (docs/features/17-population.md).
 */
export default class SpeciesSuggestionTransformer extends BaseTransformer<SpeciesSuggestion> {
  toObject() {
    return this.pick(this.resource, ['species', 'scientificName', 'kind'])
  }
}
