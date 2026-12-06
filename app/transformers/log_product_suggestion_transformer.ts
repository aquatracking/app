import { BaseTransformer } from '@adonisjs/core/transformers'
import type { ProductSuggestion } from '#services/log_entry_service'

/**
 * A product suggested by the form of a log entry, with the dose and unit
 * that choosing it pre-fills (docs/features/13-log.md).
 */
export default class LogProductSuggestionTransformer extends BaseTransformer<ProductSuggestion> {
  toObject() {
    return this.pick(this.resource, ['name', 'dose', 'doseUnit'])
  }
}
