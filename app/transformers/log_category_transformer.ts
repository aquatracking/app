import { BaseTransformer } from '@adonisjs/core/transformers'
import type { LogCategoryDefinition } from '#catalog/log_categories'

/**
 * A category of the log as the form needs it: its own fields, required or
 * not, and whether its comment is required. The form shows the fields
 * from the rules of the server, which it does not copy.
 */
export default class LogCategoryTransformer extends BaseTransformer<LogCategoryDefinition> {
  toObject() {
    return this.pick(this.resource, ['code', 'fields', 'comment'])
  }
}
