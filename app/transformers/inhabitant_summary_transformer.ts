import { iso } from '#helpers/instants'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { InhabitantSummary } from '#services/inhabitant_service'

/**
 * The totals of the entries of an inhabitant
 * (docs/features/19-interface-redesign.md, "Page d'un habitant"): a null
 * one is not shown.
 */
export default class InhabitantSummaryTransformer extends BaseTransformer<InhabitantSummary> {
  toObject() {
    const { lastCensusAt } = this.resource
    return {
      ...this.pick(this.resource, [
        'presentAtStart',
        'arrived',
        'born',
        'died',
        'removed',
        'censusDifference',
      ]),
      lastCensusAt: lastCensusAt && iso(lastCensusAt),
    }
  }
}
